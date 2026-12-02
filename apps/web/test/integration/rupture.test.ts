import { describe, expect, it } from "vitest";
import { AssessmentReportSchema } from "@psycoach/shared";
import { prisma } from "@/server/db";
import {
  completeSession,
  createSession,
  getSessionDetail,
  sendMessage,
} from "@/server/sessions/service";
import { runAssessment } from "@/server/assessment/service";
import { createUser, makePremium } from "./helpers";

const hostile = [
  "Hi. You should just delegate more.",
  "Calm down, it's not a big deal.",
  "Everyone gets stressed at work.",
  "You need to stop complaining.",
  "Just try to relax.",
  "Pull yourself together.",
];

describe("client walk-out", () => {
  it("ends the session when the client leaves, records why, and still produces feedback", async () => {
    const u = await createUser("Rupture");
    await makePremium(u.id);
    const s = await createSession(u.id, {
      scenarioId: "reluctant-client",
      interactionMode: "TEXT",
      acknowledgedTrainingNotice: true,
    });

    let ended = false;
    for (const [i, content] of hostile.entries()) {
      const r = await sendMessage(u.id, s.id, { content, clientMessageId: `cid-rupture-${i}` });
      expect(r.clientSignal).toBeNull(); // guided practice is beginner-only
      if (r.sessionEnded) {
        ended = true;
        expect(r.endReason).toBe("CLIENT_LEFT");
        expect(r.clientMessage.content).toMatch(/^\[.+\]/); // exit line starts with a non-verbal cue
        break;
      }
    }
    expect(ended).toBe(true);

    const row = await prisma.session.findUniqueOrThrow({ where: { id: s.id } });
    expect(row).toMatchObject({ status: "COMPLETED", endReason: "CLIENT_LEFT" });
    expect(row.completedAt).not.toBeNull();
    expect(await prisma.sessionAssessment.count({ where: { sessionId: s.id } })).toBe(1);

    await expect(
      sendMessage(u.id, s.id, { content: "Wait!", clientMessageId: "cid-rupture-late" }),
    ).rejects.toMatchObject({
      code: "session_not_active",
    });

    // Ending again (e.g. the student also presses "End") is harmless and keeps the client's reason.
    await completeSession(u.id, s.id);
    expect((await prisma.session.findUniqueOrThrow({ where: { id: s.id } })).endReason).toBe(
      "CLIENT_LEFT",
    );

    await runAssessment(s.id);
    const job = await prisma.sessionAssessment.findUniqueOrThrow({ where: { sessionId: s.id } });
    const report = AssessmentReportSchema.parse(job.assessmentJson);
    expect(report.highlights.join(" ")).toMatch(/ended the session early/);
    expect(report.reflectiveQuestions[0]).toMatch(/strained/);

    const detail = await getSessionDetail(u.id, s.id);
    expect(detail.endReason).toBe("CLIENT_LEFT");
    expect(detail.debrief?.timeline.at(-1)?.stance).toBe("left");
    expect(detail.debrief?.timeline.every((t) => t.sequenceNumber !== null)).toBe(true);
  });

  it("records STUDENT_ENDED when the student ends the session, and offers guided practice on beginner scenarios", async () => {
    const u = await createUser("Ender");
    const s = await createSession(u.id, {
      scenarioId: "anxious-student",
      interactionMode: "TEXT",
      acknowledgedTrainingNotice: true,
    });
    const r = await sendMessage(u.id, s.id, {
      content: "Hi Leah, what brings you here?",
      clientMessageId: "cid-ender-1",
    });
    expect(r.sessionEnded).toBe(false);
    expect(r.clientSignal?.words).toBeTruthy();
    const d = await getSessionDetail(u.id, s.id);
    expect(d.guidedAvailable).toBe(true);
    await completeSession(u.id, s.id);
    expect((await prisma.session.findUniqueOrThrow({ where: { id: s.id } })).endReason).toBe(
      "STUDENT_ENDED",
    );
  });
});
