import { Prisma } from "@prisma/client";
import {
  ASSESSMENT_SCHEMA_VERSION,
  AssessmentReportSchema,
  toBasicReport,
  verifyEvidence,
  type AssessmentReport,
  type AssessmentResponse,
  type TranscriptMessageRef,
} from "@psycoach/shared";
import { prisma } from "../db";
import { logger } from "../logger";
import { getAssessorProvider } from "../ai/config";
import type { TextProvider } from "../ai/providers";
import { getScenarioRuntime, getScenarioVersionConfig } from "../scenarios";
import { parseState } from "../simulation/state";
import { mockAssess } from "./mock-assessor";
import { llmAssess } from "./llm-assessor";
import { getEntitlements } from "../entitlements";
import { HttpError, notFound } from "../http";

const STALE_RUNNING_MS = 5 * 60_000;

/**
 * Creates the assessment job for a completed session. The unique constraint on sessionId makes
 * this idempotent: repeated calls never create duplicate jobs.
 */
export async function ensureAssessmentJob(sessionId: string) {
  const existing = await prisma.sessionAssessment.findUnique({ where: { sessionId } });
  if (existing) return existing;
  // Feedback can be switched off per scenario in the admin panel; record that as SKIPPED so the
  // report explains it rather than waiting for a report that will never come.
  const session = await prisma.session.findUniqueOrThrow({
    where: { id: sessionId },
    select: { scenarioId: true, scenarioVersion: true },
  });
  const { settings } = await getScenarioRuntime(session.scenarioId, session.scenarioVersion);
  const status = settings.feedbackEnabled ? "PENDING" : "SKIPPED";
  try {
    return await prisma.sessionAssessment.upsert({
      where: { sessionId },
      create: { sessionId, assessmentVersion: ASSESSMENT_SCHEMA_VERSION, status },
      update: {},
    });
  } catch (err) {
    // Prisma's upsert isn't atomic: a concurrent request may have created the job between its
    // read and insert. The unique constraint guarantees a single job, so return that one.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return prisma.sessionAssessment.findUniqueOrThrow({ where: { sessionId } });
    }
    throw err;
  }
}

/** Atomically claims a job so concurrent triggers can't run the same assessment twice. */
async function claimJob(sessionId: string): Promise<boolean> {
  const staleBefore = new Date(Date.now() - STALE_RUNNING_MS);
  const res = await prisma.sessionAssessment.updateMany({
    where: {
      sessionId,
      OR: [
        { status: "PENDING" },
        { status: "FAILED" },
        { status: "RUNNING", startedAt: { lt: staleBefore } },
      ],
    },
    data: { status: "RUNNING", startedAt: new Date(), attempts: { increment: 1 }, error: null },
  });
  return res.count === 1;
}

export async function runAssessment(
  sessionId: string,
  opts: { provider?: TextProvider | null } = {},
): Promise<void> {
  if (!(await claimJob(sessionId))) return;
  const started = Date.now();
  try {
    const session = await prisma.session.findUniqueOrThrow({
      where: { id: sessionId },
      include: { messages: { orderBy: { sequenceNumber: "asc" } } },
    });
    const config = await getScenarioVersionConfig(session.scenarioId, session.scenarioVersion);
    const state = parseState(session.simulationState, config);
    const transcript: TranscriptMessageRef[] = session.messages.map((m) => ({
      id: m.id,
      sequenceNumber: m.sequenceNumber,
      speaker: m.speaker,
      content: m.content,
    }));

    const outcome = {
      endedByClient: session.endReason === "CLIENT_LEFT",
      timeline: state.timeline,
    };
    const provider = opts.provider !== undefined ? opts.provider : getAssessorProvider();
    let report: AssessmentReport;
    let providerId = "mock";
    if (provider) {
      try {
        const res = await llmAssess(provider, config, transcript, outcome);
        report = res.report;
        providerId = provider.id;
        await prisma.usageRecord.create({
          data: {
            userId: session.userId,
            sessionId,
            usageType: "ASSESSMENT",
            quantity: res.usage.inputTokens + res.usage.outputTokens,
            provider: provider.id,
          },
        });
      } catch (err) {
        logger.warn("assessment.llm_failed_fallback_to_mock", {
          sessionId,
          error: err instanceof Error ? err.message : "unknown",
        });
        report = mockAssess({ config, transcript, disclosedIds: state.disclosed, outcome });
        report.limitations.unshift(
          "The AI assessor was unavailable or returned invalid output, so PsychCoach's offline rule-based feedback was used instead.",
        );
      }
    } else {
      report = mockAssess({ config, transcript, disclosedIds: state.disclosed, outcome });
    }

    // Defence in depth: re-verify every quote and validate the final schema before storing.
    const verified = verifyEvidence(report, transcript).report;
    const final = AssessmentReportSchema.parse(verified);
    await prisma.sessionAssessment.update({
      where: { sessionId },
      data: {
        status: "COMPLETED",
        assessmentJson: final as unknown as Prisma.InputJsonValue,
        provider: providerId,
        assessmentVersion: ASSESSMENT_SCHEMA_VERSION,
      },
    });
    logger.info("assessment.completed", {
      sessionId,
      provider: providerId,
      ms: Date.now() - started,
    });
  } catch (err) {
    logger.error("assessment.failed", {
      sessionId,
      error: err instanceof Error ? err.message : "unknown",
    });
    await prisma.sessionAssessment.update({
      where: { sessionId },
      data: { status: "FAILED", error: "Feedback could not be generated. You can try again." },
    });
  }
}

export async function getAssessmentForUser(
  userId: string,
  sessionId: string,
): Promise<AssessmentResponse> {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId },
    include: { assessment: true },
  });
  if (!session) throw notFound("Session");
  const ent = await getEntitlements(userId);
  const detail = ent.limits.reportDetail;
  const a = session.assessment;
  if (!a) {
    if (session.status !== "COMPLETED")
      throw new HttpError(409, "session_active", "Feedback is available after the session ends.");
    return { sessionId, status: "PENDING", detail, report: null, error: null };
  }
  let report: AssessmentReport | null = null;
  if (a.status === "COMPLETED" && a.assessmentJson) {
    const parsed = AssessmentReportSchema.safeParse(a.assessmentJson);
    report = parsed.success ? (detail === "full" ? parsed.data : toBasicReport(parsed.data)) : null;
  }
  return { sessionId, status: a.status, detail, report, error: a.error };
}
