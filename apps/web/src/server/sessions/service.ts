import { Prisma } from "@prisma/client";
import type {
  CreateSessionRequestSchema,
  MessageDTO,
  SendMessageRequest,
  SendMessageResponse,
  SessionDetailDTO,
  SessionSummaryDTO,
} from "@psycoach/shared";
import type { z } from "zod";
import { signalWords, type ClientSignal, type ScenarioConfig } from "@psycoach/shared";
import type { SessionMessage } from "@prisma/client";
import { prisma } from "../db";
import { logger } from "../logger";
import { HttpError, notFound } from "../http";
import { getSimulatorProvider, simulatorInfo } from "../ai/config";
import type { TextProvider } from "../ai/providers";
import { assertScenarioAccess, assertSessionAllowance, getEntitlements } from "../entitlements";
import { getPublishedScenario, getScenarioRuntime } from "../scenarios";
import { initialState, parseState, type SimulationState } from "../simulation/state";
import { generateClientTurn } from "../simulation/simulator";
import { ensureAssessmentJob } from "../assessment/service";

/** A session idle longer than this is shown as interrupted but can still be resumed or ended. */
export const IDLE_GRACE_MS = 5 * 60_000;

export function toMessageDTO(
  m: Pick<SessionMessage, "id" | "speaker" | "content" | "sequenceNumber" | "createdAt">,
): MessageDTO {
  return {
    id: m.id,
    speaker: m.speaker,
    content: m.content,
    sequenceNumber: m.sequenceNumber,
    createdAt: m.createdAt.toISOString(),
  };
}

/** All session reads/writes are scoped by the authenticated userId (server-side authorisation). */
async function getOwnedSession(userId: string, sessionId: string) {
  const session = await prisma.session.findFirst({ where: { id: sessionId, userId } });
  if (!session) throw notFound("Session");
  return session;
}

export async function createSession(
  userId: string,
  input: z.output<typeof CreateSessionRequestSchema>,
) {
  const scenario = await getPublishedScenario(input.scenarioId);
  const ent = await getEntitlements(userId);
  assertScenarioAccess(ent, scenario.config.accessTier);
  if (input.interactionMode === "VOICE" && !scenario.settings.voiceEnabled) {
    throw new HttpError(
      409,
      "voice_not_available",
      "Voice practice is switched off for this scenario. Text mode is available.",
    );
  }
  if (input.interactionMode === "VOICE" && ent.limits.monthlyVoiceMinutes === 0) {
    throw new HttpError(
      402,
      "voice_not_included",
      "Voice practice is not included in your plan. Text mode is available.",
    );
  }
  await assertSessionAllowance(userId, ent);

  const { config } = await getScenarioRuntime(scenario.row.id, scenario.row.version);
  const sim = simulatorInfo();
  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.session.create({
      data: {
        userId,
        scenarioId: scenario.row.id,
        scenarioVersion: scenario.row.version,
        interactionMode: input.interactionMode,
        simulationState: initialState(config) as unknown as Prisma.InputJsonValue,
        simulatorProvider: sim.provider,
        privacyAcknowledgedAt: new Date(),
      },
    });
    await tx.usageRecord.create({
      data: { userId, sessionId: created.id, usageType: "SIMULATION_SESSION", quantity: 1 },
    });
    return created;
  });
  logger.info("session.created", {
    sessionId: session.id,
    userId,
    scenario: scenario.config.slug,
    version: scenario.row.version,
    mode: input.interactionMode,
  });
  return session;
}

type SessionWithRelations = Prisma.SessionGetPayload<{
  include: {
    scenario: true;
    assessment: { select: { status: true } };
    _count: { select: { messages: true } };
  };
}>;

function toSummaryDTO(s: SessionWithRelations): SessionSummaryDTO {
  return {
    id: s.id,
    scenario: {
      id: s.scenario.id,
      title: s.scenario.title,
      slug: s.scenario.slug,
      difficulty: s.scenario.difficulty as SessionSummaryDTO["scenario"]["difficulty"],
    },
    scenarioVersion: s.scenarioVersion,
    status: s.status,
    interactionMode: s.interactionMode,
    startedAt: s.startedAt.toISOString(),
    completedAt: s.completedAt?.toISOString() ?? null,
    lastActivityAt: s.lastActivityAt.toISOString(),
    durationSeconds: s.durationSeconds,
    messageCount: s._count.messages,
    assessmentStatus: s.assessment?.status ?? null,
    endReason: s.endReason ?? null,
  };
}

export async function listSessions(
  userId: string,
  opts: { status?: "ACTIVE" | "COMPLETED"; limit?: number } = {},
) {
  const rows = await prisma.session.findMany({
    where: { userId, ...(opts.status ? { status: opts.status } : {}) },
    orderBy: { startedAt: "desc" },
    take: Math.min(opts.limit ?? 50, 100),
    include: {
      scenario: true,
      assessment: { select: { status: true } },
      _count: { select: { messages: true } },
    },
  });
  return rows.map(toSummaryDTO);
}

export async function getSessionDetail(
  userId: string,
  sessionId: string,
): Promise<SessionDetailDTO> {
  const s = await prisma.session.findFirst({
    where: { id: sessionId, userId },
    include: {
      scenario: true,
      assessment: { select: { status: true } },
      _count: { select: { messages: true } },
      messages: { orderBy: { sequenceNumber: "asc" } },
    },
  });
  if (!s) throw notFound("Session");
  const { config, settings } = await getScenarioRuntime(s.scenarioId, s.scenarioVersion);
  const ent = await getEntitlements(userId);
  const state = parseState(s.simulationState, config);
  const studentMessagesUsed = s.messages.filter((m) => m.speaker === "STUDENT").length;
  const isDone = s.status !== "ACTIVE";
  const sim =
    s.simulatorProvider === "mock"
      ? {
          provider: "mock",
          mock: true,
          // Sessions keep the mode they started in; say so if AI has since been configured.
          label: simulatorInfo().mock
            ? "Offline demo simulator (rule-based, no AI provider configured)"
            : "This session started in demo mode before an AI provider was configured. Start a new session to practise with the AI client",
        }
      : {
          provider: s.simulatorProvider,
          mock: false,
          label: `AI simulated client (${s.simulatorProvider})`,
        };
  return {
    ...toSummaryDTO(s),
    messages: s.messages.map(toMessageDTO),
    client: {
      name: config.clientProfile.name,
      age: config.clientProfile.age,
      pronouns: config.clientProfile.pronouns,
      avatar: config.clientProfile.avatar,
    },
    simulator: sim,
    limits: { maxStudentMessages: ent.limits.maxStudentMessagesPerSession, studentMessagesUsed },
    guidedAvailable: settings.guidedEnabled,
    clientSignal: clientSignalFor(settings.guidedEnabled, config, state),
    debrief: isDone
      ? {
          hiddenBackground: config.hiddenBackground,
          disclosed: config.disclosureMap
            .filter((d) => state.disclosed.includes(d.id))
            .map((d) => ({ topic: d.topic, summary: d.summary })),
          notDisclosed: config.disclosureMap
            .filter((d) => !state.disclosed.includes(d.id))
            .map((d) => ({ topic: d.topic, summary: d.summary })),
          timeline: state.timeline.map((t) => ({
            turn: t.turn,
            sequenceNumber: t.sequenceNumber,
            trust: t.trust,
            frustration: t.frustration,
            stance: t.stance,
            repaired: t.repaired,
          })),
        }
      : null,
  };
}

/**
 * Persists a student message and the fictional client's reply. The AI call happens before
 * anything is written, so a provider failure leaves no half-finished turn; the client can retry
 * with the same clientMessageId, which also makes network retries idempotent.
 */
export async function sendMessage(
  userId: string,
  sessionId: string,
  input: SendMessageRequest,
  opts: { provider?: TextProvider | null } = {},
): Promise<SendMessageResponse> {
  const session = await getOwnedSession(userId, sessionId);
  const ent = await getEntitlements(userId);
  const max = ent.limits.maxStudentMessagesPerSession;

  const existing = await prisma.sessionMessage.findUnique({
    where: { sessionId_clientMessageId: { sessionId, clientMessageId: input.clientMessageId } },
  });
  if (existing) {
    const reply = await prisma.sessionMessage.findFirst({
      where: { sessionId, replyToId: existing.id },
    });
    if (reply) {
      const used = await prisma.sessionMessage.count({ where: { sessionId, speaker: "STUDENT" } });
      const rt = await getScenarioRuntime(session.scenarioId, session.scenarioVersion);
      const ended = session.endReason === "CLIENT_LEFT";
      return {
        studentMessage: toMessageDTO(existing),
        clientMessage: toMessageDTO(reply),
        limits: { maxStudentMessages: max, studentMessagesUsed: used },
        sessionEnded: ended,
        endReason: session.endReason ?? null,
        clientSignal: clientSignalFor(
          rt.settings.guidedEnabled,
          rt.config,
          parseState(session.simulationState, rt.config),
        ),
      };
    }
  }

  if (session.status !== "ACTIVE")
    throw new HttpError(409, "session_not_active", "This session has ended.");
  const history = await prisma.sessionMessage.findMany({
    where: { sessionId },
    orderBy: { sequenceNumber: "asc" },
  });
  const studentCount = history.filter((m) => m.speaker === "STUDENT").length;
  if (studentCount >= max) {
    throw new HttpError(
      409,
      "message_limit",
      `This session has reached its limit of ${max} messages. Please end the session to see your feedback.`,
    );
  }

  const { config, settings } = await getScenarioRuntime(
    session.scenarioId,
    session.scenarioVersion,
  );
  const state = parseState(session.simulationState, config);
  const provider =
    opts.provider !== undefined
      ? opts.provider
      : session.simulatorProvider === "mock"
        ? null
        : getSimulatorProvider();
  const started = Date.now();
  const nextSeq = (history.at(-1)?.sequenceNumber ?? 0) + 1;
  let result;
  try {
    result = await generateClientTurn({
      config,
      state,
      history,
      studentText: input.content,
      seed: `${sessionId}:${studentCount}`,
      provider,
      studentSequenceNumber: nextSeq,
    });
  } catch (err) {
    logger.warn("session.simulator_error", {
      sessionId,
      provider: provider?.id,
      error: err instanceof Error ? err.message : "unknown",
    });
    throw new HttpError(
      502,
      "simulator_unavailable",
      "The simulated client couldn't respond just now. Your message wasn't lost — please try sending it again.",
    );
  }

  // The client walking out ends the session in the same transaction as their exit line.
  const clientLeft = result.state.stance === "left";
  const now = new Date();
  try {
    const [studentMessage, clientMessage] = await prisma.$transaction(async (tx) => {
      // Optimistic concurrency: only advance if the session is still active and unchanged.
      const updated = await tx.session.updateMany({
        where: { id: sessionId, userId, status: "ACTIVE", lastActivityAt: session.lastActivityAt },
        data: {
          simulationState: result.state as unknown as Prisma.InputJsonValue,
          lastActivityAt: now,
          ...(clientLeft
            ? {
                status: "COMPLETED" as const,
                completedAt: now,
                endReason: "CLIENT_LEFT" as const,
                durationSeconds: computeDurationSeconds(session.startedAt, now, now),
              }
            : {}),
        },
      });
      if (updated.count !== 1)
        throw new HttpError(409, "conflict", "The session changed while sending. Please retry.");
      const sm = await tx.sessionMessage.create({
        data: {
          sessionId,
          speaker: "STUDENT",
          content: input.content,
          sequenceNumber: nextSeq,
          clientMessageId: input.clientMessageId,
        },
      });
      const cm = await tx.sessionMessage.create({
        data: {
          sessionId,
          speaker: "CLIENT",
          content: result.reply,
          sequenceNumber: nextSeq + 1,
          replyToId: sm.id,
        },
      });
      if (result.provider !== "mock") {
        await tx.usageRecord.create({
          data: {
            userId,
            sessionId,
            usageType: "AI_TEXT_TURN",
            quantity: result.usage.inputTokens + result.usage.outputTokens,
            provider: result.provider,
          },
        });
      }
      return [sm, cm];
    });
    logger.info("session.turn", {
      sessionId,
      provider: result.provider,
      ms: Date.now() - started,
      seq: nextSeq,
      stance: result.state.stance,
    });
    if (clientLeft) {
      await ensureAssessmentJob(sessionId);
      logger.info("session.client_left", { sessionId, userId, turns: result.state.studentTurns });
    }
    return {
      studentMessage: toMessageDTO(studentMessage),
      clientMessage: toMessageDTO(clientMessage),
      limits: { maxStudentMessages: max, studentMessagesUsed: studentCount + 1 },
      sessionEnded: clientLeft,
      endReason: clientLeft ? "CLIENT_LEFT" : null,
      clientSignal: clientSignalFor(settings.guidedEnabled, config, result.state),
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(
        409,
        "conflict",
        "Another message was sent at the same time. Please retry.",
      );
    }
    throw err;
  }
}

/** Voice transcripts are appended without generating text replies (the voice provider replied). */
export async function appendTranscript(
  userId: string,
  sessionId: string,
  entries: { speaker: "STUDENT" | "CLIENT"; content: string; clientMessageId: string }[],
) {
  const session = await getOwnedSession(userId, sessionId);
  if (session.status !== "ACTIVE")
    throw new HttpError(409, "session_not_active", "This session has ended.");
  return prisma.$transaction(async (tx) => {
    const last = await tx.sessionMessage.findFirst({
      where: { sessionId },
      orderBy: { sequenceNumber: "desc" },
    });
    let seq = last?.sequenceNumber ?? 0;
    const created: MessageDTO[] = [];
    for (const e of entries) {
      const dup = await tx.sessionMessage.findUnique({
        where: { sessionId_clientMessageId: { sessionId, clientMessageId: e.clientMessageId } },
      });
      if (dup) continue;
      seq += 1;
      const m = await tx.sessionMessage.create({
        data: {
          sessionId,
          speaker: e.speaker,
          content: e.content,
          sequenceNumber: seq,
          clientMessageId: e.clientMessageId,
        },
      });
      created.push(toMessageDTO(m));
    }
    await tx.session.update({ where: { id: sessionId }, data: { lastActivityAt: new Date() } });
    return created;
  });
}

export function computeDurationSeconds(
  startedAt: Date,
  lastActivityAt: Date,
  completedAt: Date,
): number {
  // Don't count long idle gaps after the last message (e.g. a tab left open overnight).
  const effectiveEnd = Math.min(completedAt.getTime(), lastActivityAt.getTime() + IDLE_GRACE_MS);
  return Math.max(0, Math.round((effectiveEnd - startedAt.getTime()) / 1000));
}

/**
 * Ends a session exactly once. Concurrent or repeated calls are safe: only the first transition
 * from ACTIVE succeeds, and the assessment job is created idempotently.
 */
export async function completeSession(userId: string, sessionId: string) {
  const session = await getOwnedSession(userId, sessionId);
  if (session.status === "ACTIVE") {
    const now = new Date();
    const res = await prisma.session.updateMany({
      where: { id: sessionId, userId, status: "ACTIVE" },
      data: {
        status: "COMPLETED",
        completedAt: now,
        endReason: "STUDENT_ENDED",
        durationSeconds: computeDurationSeconds(session.startedAt, session.lastActivityAt, now),
      },
    });
    if (res.count === 1) logger.info("session.completed", { sessionId, userId });
  }
  const job = await ensureAssessmentJob(sessionId);
  const fresh = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  return { session: fresh, assessmentStatus: job.status };
}

export async function deleteSession(userId: string, sessionId: string) {
  const res = await prisma.session.deleteMany({ where: { id: sessionId, userId } });
  if (res.count === 0) throw notFound("Session");
  logger.info("session.deleted", { sessionId, userId });
}

export async function deleteAllSessions(userId: string) {
  const res = await prisma.session.deleteMany({ where: { userId } });
  logger.info("session.deleted_all", { userId, count: res.count });
  return res.count;
}

/**
 * The opt-in guided practice indicator. Offered on beginner scenarios by default; the admin panel
 * can switch it on or off per scenario (see EffectiveScenarioSettings.guidedEnabled).
 */
export function clientSignalFor(
  guidedEnabled: boolean,
  config: ScenarioConfig,
  state: SimulationState,
): ClientSignal | null {
  if (!guidedEnabled) return null;
  return { stance: state.stance, words: signalWords(state.stance, state.emotion.trust) };
}
