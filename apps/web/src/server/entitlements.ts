import {
  COMPLIMENTARY_STATUS,
  PLAN_MARKETING,
  parseEmailList,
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

/** An admin override applies while it has no expiry or the expiry is still in the future. */
export function activeOverridePlan(
  override: { plan: string; expiresAt: Date | null } | null | undefined,
  now = new Date(),
): PlanId | null {
  if (!override) return null;
  if (override.expiresAt && override.expiresAt.getTime() <= now.getTime()) return null;
  return override.plan === "premium" ? "premium" : "free";
}

/** AppSetting key for the plan-wide voice switch set in the admin panel. */
export const planVoiceKey = (plan: PlanId) => `voice.${plan}`;

/** Plan-wide voice switches from the admin panel. Default: on (the allowance still applies). */
export async function getPlanVoiceSwitches(): Promise<Record<PlanId, boolean>> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: [planVoiceKey("free"), planVoiceKey("premium")] } },
  });
  const get = (plan: PlanId) => rows.find((r) => r.key === planVoiceKey(plan))?.value !== false;
  return { free: get("free"), premium: get("premium") };
}

/** Plan limits from the environment, with the admin panel's plan-wide voice switch applied. */
export async function effectivePlanLimits(): Promise<Record<PlanId, PlanLimits>> {
  const [base, voice] = [planLimits(), await getPlanVoiceSwitches()];
  const apply = (plan: PlanId): PlanLimits =>
    voice[plan] ? base[plan] : { ...base[plan], monthlyVoiceMinutes: 0 };
  return { free: apply("free"), premium: apply("premium") };
}

const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

/**
 * Resolves the user's plan server-side from their Subscription record, applying
 * COMPLIMENTARY_PREMIUM_EMAILS on every check so operator grants (and revocations) take effect
 * immediately, without waiting for a deploy step. Paid subscriptions are never modified.
 * An unexpired admin PlanOverride takes priority over everything else.
 */
export async function getEntitlements(userId: string, now = new Date()): Promise<Entitlements> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, isAnonymous: true, subscription: true, planOverride: true },
  });
  let sub = user?.subscription ?? null;
  const listed =
    !!user &&
    !user.isAnonymous &&
    parseEmailList(process.env.COMPLIMENTARY_PREMIUM_EMAILS).includes(user.email.toLowerCase());
  const paid = !!sub?.providerSubscriptionId && PAID_STATUSES.has(sub.status);

  if (listed && !paid && !(sub?.status === COMPLIMENTARY_STATUS && sub.plan === "premium")) {
    sub = await prisma.subscription.upsert({
      where: { userId },
      create: { userId, plan: "premium", status: COMPLIMENTARY_STATUS },
      update: {
        plan: "premium",
        status: COMPLIMENTARY_STATUS,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      },
    });
  } else if (!listed && sub?.status === COMPLIMENTARY_STATUS) {
    sub = await prisma.subscription.update({
      where: { userId },
      data: { plan: "free", status: "inactive" },
    });
  }
  // An admin override wins over Stripe and the complimentary list (see PlanOverride).
  const plan = activeOverridePlan(user?.planOverride, now) ?? resolvePlan(sub, now);
  return { plan, limits: (await effectivePlanLimits())[plan] };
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
    throw new HttpError(402, "upgrade_required", "This scenario is part of PsychCoach Premium.");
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
  // Entitlements first: they may apply a complimentary grant that the subscription read should see.
  const ent = await getEntitlements(userId);
  const [usage, sub] = await Promise.all([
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
