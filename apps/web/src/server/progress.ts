import {
  ASSESSMENT_DIMENSION_KEYS,
  AssessmentReportSchema,
  DIMENSION_LABELS,
  PROGRESS_DISCLAIMER,
  type Indicator,
  type ProgressDTO,
} from "@psycoach/shared";
import { prisma } from "./db";
import { getEntitlements } from "./entitlements";

const WEEKS = 8;

function startOfUtcWeek(d: Date) {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

/** Educational reflection on the student's own practice. No comparison with other students. */
export async function getProgress(userId: string, now = new Date()): Promise<ProgressDTO> {
  const ent = await getEntitlements(userId);
  const sessions = await prisma.session.findMany({
    where: { userId },
    orderBy: { startedAt: "asc" },
    select: {
      id: true,
      scenarioId: true,
      status: true,
      startedAt: true,
      durationSeconds: true,
      assessment: { select: { status: true, assessmentJson: true } },
    },
  });

  const firstWeek = startOfUtcWeek(new Date(now.getTime() - (WEEKS - 1) * 7 * 86400_000));
  const weekly = Array.from({ length: WEEKS }, (_, i) => ({
    weekStart: new Date(firstWeek.getTime() + i * 7 * 86400_000).toISOString(),
    sessions: 0,
    minutes: 0,
  }));
  for (const s of sessions) {
    const idx = Math.floor(
      (startOfUtcWeek(s.startedAt).getTime() - firstWeek.getTime()) / (7 * 86400_000),
    );
    if (idx >= 0 && idx < WEEKS) {
      weekly[idx]!.sessions += 1;
      weekly[idx]!.minutes += Math.round((s.durationSeconds ?? 0) / 60);
    }
  }

  const history = new Map<string, { sessionId: string; date: string; indicator: Indicator }[]>();
  for (const s of sessions) {
    if (s.assessment?.status !== "COMPLETED") continue;
    const parsed = AssessmentReportSchema.safeParse(s.assessment.assessmentJson);
    if (!parsed.success) continue;
    for (const d of parsed.data.dimensions) {
      if (!history.has(d.key)) history.set(d.key, []);
      history
        .get(d.key)!
        .push({ sessionId: s.id, date: s.startedAt.toISOString(), indicator: d.indicator });
    }
  }

  const dimensions = ASSESSMENT_DIMENSION_KEYS.map((key) => {
    const h = history.get(key) ?? [];
    const assessed = h.filter((x) => x.indicator !== "insufficient_evidence");
    return {
      key,
      label: DIMENSION_LABELS[key],
      assessedSessions: assessed.length,
      latest: h.at(-1)?.indicator ?? null,
      history: ent.limits.progressTrends ? h.slice(-10) : h.slice(-1),
    };
  });

  const rank: Record<Indicator, number> = {
    insufficient_evidence: 0,
    emerging: 1,
    developing: 2,
    consistent: 3,
  };
  const practiseNext = dimensions
    .filter((d) => d.latest !== null && d.latest !== "consistent")
    .sort((a, b) => rank[a.latest!] - rank[b.latest!])
    .slice(0, 3)
    .map((d) => ({
      key: d.key,
      label: d.label,
      reason:
        d.latest === "insufficient_evidence"
          ? "Your recent sessions didn't give much opportunity to show this — try a scenario that focuses on it."
          : `Most recently reflected as "${d.latest}". A focused practice session could help you build on it.`,
    }));

  const completed = sessions.filter((s) => s.status === "COMPLETED");
  return {
    totals: {
      sessionsStarted: sessions.length,
      sessionsCompleted: completed.length,
      practiceMinutes: Math.round(sessions.reduce((n, s) => n + (s.durationSeconds ?? 0), 0) / 60),
      scenariosTried: new Set(sessions.map((s) => s.scenarioId)).size,
    },
    weeklyActivity: weekly,
    trendsAvailable: ent.limits.progressTrends,
    dimensions,
    practiseNext,
    disclaimer: PROGRESS_DISCLAIMER,
  };
}
