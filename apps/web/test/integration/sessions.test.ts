import { describe, expect, it } from "vitest";
import { AssessmentReportSchema, quoteAppearsIn } from "@psycoach/shared";
import { prisma } from "@/server/db";
import {
  completeSession,
  createSession,
  deleteSession,
  getSessionDetail,
  sendMessage,
} from "@/server/sessions/service";
import { getAssessmentForUser, runAssessment } from "@/server/assessment/service";
import { getProgress } from "@/server/progress";
import { createUser, makePremium } from "./helpers";

const start = (userId: string, scenarioId = "anxious-student") =>
  createSession(userId, { scenarioId, interactionMode: "TEXT", acknowledgedTrainingNotice: true });

describe("session lifecycle", () => {
  it("creates a versioned session, persists messages, completes once and produces a single assessment", async () => {
    const u = await createUser("Lifecycle");
    const s = await start(u.id);
    expect(s.status).toBe("ACTIVE");
    expect(s.scenarioVersion).toBeGreaterThanOrEqual(1);
    expect(s.simulatorProvider).toBe("mock");

    const lines = [
      "Hi Leah, I'm Sam, a trainee. We have about 20 minutes and this is confidential. What brings you here today?",
      "It sounds like the exams have been weighing on you. How has your sleep been?",
      "That sounds exhausting. What goes through your mind when you lie awake?",
    ];
    for (const [i, content] of lines.entries()) {
      const r = await sendMessage(u.id, s.id, { content, clientMessageId: `cid-lifecycle-${i}` });
      expect(r.studentMessage.sequenceNumber).toBe(i * 2 + 1);
      expect(r.clientMessage.sequenceNumber).toBe(i * 2 + 2);
    }
    const msgs = await prisma.sessionMessage.findMany({
      where: { sessionId: s.id },
      orderBy: { sequenceNumber: "asc" },
    });
    expect(msgs.map((m) => m.speaker)).toEqual([
      "STUDENT",
      "CLIENT",
      "STUDENT",
      "CLIENT",
      "STUDENT",
      "CLIENT",
    ]);
    expect(msgs.every((m) => m.createdAt instanceof Date)).toBe(true);

    // Duplicate completion (e.g. double-click or retry after network loss) is safe.
    const [a, b] = await Promise.all([completeSession(u.id, s.id), completeSession(u.id, s.id)]);
    expect(a.session.status).toBe("COMPLETED");
    expect(b.session.completedAt?.getTime()).toBe(a.session.completedAt?.getTime());
    expect(await prisma.sessionAssessment.count({ where: { sessionId: s.id } })).toBe(1);

    // Concurrent assessment triggers run the job once.
    await Promise.all([runAssessment(s.id), runAssessment(s.id)]);
    const job = await prisma.sessionAssessment.findUniqueOrThrow({ where: { sessionId: s.id } });
    expect(job.status).toBe("COMPLETED");
    expect(job.attempts).toBe(1);
    const report = AssessmentReportSchema.parse(job.assessmentJson);
    for (const d of report.dimensions)
      for (const e of d.evidence) {
        const m = msgs.find((x) => x.id === e.messageId)!;
        expect(quoteAppearsIn(e.quote, m.content)).toBe(true);
      }

    const res = await getAssessmentForUser(u.id, s.id);
    expect(res.status).toBe("COMPLETED");
    expect(res.detail).toBe("basic");
    expect(res.report?.dimensions.every((d) => d.relevance === "focus")).toBe(true);

    const detail = await getSessionDetail(u.id, s.id);
    expect(detail.debrief?.hiddenBackground).toBeTruthy();
    const progress = await getProgress(u.id);
    expect(progress.totals.sessionsCompleted).toBe(1);
  });

  it("does not reveal hidden background while the session is active", async () => {
    const u = await createUser("Hidden");
    const s = await start(u.id);
    const d = await getSessionDetail(u.id, s.id);
    expect(d.debrief).toBeNull();
    expect(JSON.stringify(d)).not.toContain("narrowly passed");
  });

  it("de-duplicates retried messages by clientMessageId", async () => {
    const u = await createUser("Retry");
    const s = await start(u.id);
    const first = await sendMessage(u.id, s.id, {
      content: "Hello, what brings you here?",
      clientMessageId: "cid-dup-0001",
    });
    const again = await sendMessage(u.id, s.id, {
      content: "Hello, what brings you here?",
      clientMessageId: "cid-dup-0001",
    });
    expect(again.clientMessage.id).toBe(first.clientMessage.id);
    expect(await prisma.sessionMessage.count({ where: { sessionId: s.id } })).toBe(2);
  });

  it("rejects messages after completion", async () => {
    const u = await createUser("Ended");
    const s = await start(u.id);
    await completeSession(u.id, s.id);
    await expect(
      sendMessage(u.id, s.id, { content: "Hello?", clientMessageId: "cid-ended-001" }),
    ).rejects.toMatchObject({ code: "session_not_active" });
  });

  it("leaves no half-written turn when the AI provider fails", async () => {
    const u = await createUser("ProviderFail");
    const s = await start(u.id);
    const failing = {
      id: "boom",
      model: "x",
      complete: async () => {
        throw new Error("down");
      },
    };
    await expect(
      sendMessage(
        u.id,
        s.id,
        { content: "Hi", clientMessageId: "cid-fail-0001" },
        { provider: failing },
      ),
    ).rejects.toMatchObject({ status: 502 });
    expect(await prisma.sessionMessage.count({ where: { sessionId: s.id } })).toBe(0);
  });
});

describe("user access isolation", () => {
  it("prevents one student from reading, messaging, completing or deleting another's session", async () => {
    const alice = await createUser("Alice");
    const bob = await createUser("Bob");
    const s = await start(alice.id);
    await expect(getSessionDetail(bob.id, s.id)).rejects.toMatchObject({ status: 404 });
    await expect(
      sendMessage(bob.id, s.id, { content: "hi", clientMessageId: "cid-iso-00001" }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(completeSession(bob.id, s.id)).rejects.toMatchObject({ status: 404 });
    await expect(getAssessmentForUser(bob.id, s.id)).rejects.toMatchObject({ status: 404 });
    await expect(deleteSession(bob.id, s.id)).rejects.toMatchObject({ status: 404 });
    expect((await prisma.session.findUnique({ where: { id: s.id } }))?.status).toBe("ACTIVE");
  });
});

describe("usage allowance and entitlements", () => {
  it("blocks premium scenarios on the free plan and allows them on premium", async () => {
    const u = await createUser("Gate");
    await expect(start(u.id, "inner-critic")).rejects.toMatchObject({
      status: 402,
      code: "upgrade_required",
    });
    await makePremium(u.id);
    await expect(start(u.id, "inner-critic")).resolves.toMatchObject({ status: "ACTIVE" });
  });

  it("enforces the monthly session allowance (deleting sessions does not restore it)", async () => {
    const u = await createUser("Allowance");
    const sessions = [];
    for (let i = 0; i < 3; i++) sessions.push(await start(u.id));
    await deleteSession(u.id, sessions[0]!.id);
    await expect(start(u.id)).rejects.toMatchObject({ status: 402, code: "allowance_exhausted" });
  });

  it("rejects voice sessions for plans without voice minutes", async () => {
    const u = await createUser("Voice");
    await expect(
      createSession(u.id, {
        scenarioId: "anxious-student",
        interactionMode: "VOICE",
        acknowledgedTrainingNotice: true,
      }),
    ).rejects.toMatchObject({ code: "voice_not_included" });
  });

  it("enforces the per-session message cap", async () => {
    process.env.FREE_MAX_MESSAGES_PER_SESSION = "2";
    try {
      const u = await createUser("Cap");
      const s = await start(u.id);
      await sendMessage(u.id, s.id, { content: "Hi", clientMessageId: "cid-cap-00001" });
      await sendMessage(u.id, s.id, { content: "How are you?", clientMessageId: "cid-cap-00002" });
      await expect(
        sendMessage(u.id, s.id, { content: "And?", clientMessageId: "cid-cap-00003" }),
      ).rejects.toMatchObject({ code: "message_limit" });
    } finally {
      delete process.env.FREE_MAX_MESSAGES_PER_SESSION;
    }
  });
});
