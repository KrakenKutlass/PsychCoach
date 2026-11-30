import {
  PLAN_MARKETING,
  canAccessScenario,
  remainingAllowance,
  resolvePlan,
  startOfUtcMonth,
  type AccessTier,
  type PlanId,
  type PlanLimits,
  type UsageDTO,
} from "@psycoach/shared";
import { prisma } from "./db";
import { planLimits } from "./env";
import { HttpError } from "./http";

export interface Entitlements {
  plan: PlanId;
  limits: PlanLimits;
}

/** Resolves the user's plan from the server-side Subscription record only. */
export async function getEntitlements(userId: string, now = new Date()): Promise<Entitlements> {
  const sub = await prisma.subscription.findUnique({ where: { userId } });
  const plan = resolvePlan(sub, now);
  return { plan, limits: planLimits()[plan] };
}

export async function getMonthlyUsage(userId: string, now = new Date()) {
  const since = startOfUtcMonth(now);
  const rows = await prisma.usageRecord.groupBy({
    by: ["usageType"],
    where: {
      userId,
      createdAt: { gte: since },
      usageType: { in: ["SIMULATION_SESSION", "VOICE_SECONDS"] },
    },
    _sum: { quantity: true },
  });
  const sum = (t: string) => rows.find((r) => r.usageType === t)?._sum.quantity ?? 0;
  return {
    since,
    sessionsThisMonth: sum("SIMULATION_SESSION"),
    voiceSecondsThisMonth: sum("VOICE_SECONDS"),
  };
}

export function assertScenarioAccess(ent: Entitlements, tier: AccessTier) {
  if (!canAccessScenario(ent.limits, tier)) {
    throw new HttpError(402, "upgrade_required", "This scenario is part of PsyCoach Premium.");
  }
}

export async function assertSessionAllowance(userId: string, ent: Entitlements) {
  const usage = await getMonthlyUsage(userId);
  if (usage.sessionsThisMonth >= ent.limits.monthlySessions) {
    throw new HttpError(
      402,
      "allowance_exhausted",
      `You've used all ${ent.limits.monthlySessions} practice sessions included in your plan this month.`,
    );
  }
}

export async function getUsageDTO(userId: string): Promise<UsageDTO> {
  const [ent, usage, sub] = await Promise.all([
    getEntitlements(userId),
    getMonthlyUsage(userId),
    prisma.subscription.findUnique({ where: { userId } }),
  ]);
  const remaining = remainingAllowance(ent.limits, usage);
  return {
    plan: ent.plan,
    planName: PLAN_MARKETING[ent.plan].name,
    periodStart: usage.since.toISOString(),
    limits: { ...ent.limits },
    used: { sessions: usage.sessionsThisMonth, voiceSeconds: usage.voiceSecondsThisMonth },
    remaining: { sessions: remaining.sessions, voiceSeconds: remaining.voiceSeconds },
    subscription: sub
      ? {
          status: sub.status,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        }
      : null,
  };
}
