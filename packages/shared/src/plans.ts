import { z } from "zod";
import type { AccessTier } from "./scenario";

export const PLAN_IDS = ["free", "premium"] as const;
export const PlanIdSchema = z.enum(PLAN_IDS);
export type PlanId = z.infer<typeof PlanIdSchema>;

export interface PlanLimits {
  /** Simulation sessions that can be started per calendar month (UTC). */
  monthlySessions: number;
  /** Student messages per session (bounds AI cost per session). */
  maxStudentMessagesPerSession: number;
  /** Voice minutes per calendar month. 0 disables voice. Never unlimited by default. */
  monthlyVoiceMinutes: number;
  scenarioAccess: "free_tier" | "all";
  reportDetail: "basic" | "full";
  progressTrends: boolean;
}

export const DEFAULT_PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    monthlySessions: 3,
    maxStudentMessagesPerSession: 30,
    monthlyVoiceMinutes: 0,
    scenarioAccess: "free_tier",
    reportDetail: "basic",
    progressTrends: false,
  },
  premium: {
    monthlySessions: 60,
    maxStudentMessagesPerSession: 120,
    monthlyVoiceMinutes: 120,
    scenarioAccess: "all",
    reportDetail: "full",
    progressTrends: true,
  },
};

export const PLAN_MARKETING: Record<PlanId, { name: string; tagline: string; features: string[] }> =
  {
    free: {
      name: "Free",
      tagline: "Try a guided introductory practice session.",
      features: [
        "Introductory scenario",
        "Limited monthly text sessions",
        "Basic educational feedback",
        "Session history",
      ],
    },
    premium: {
      name: "Premium",
      tagline: "The full scenario library and detailed reflective feedback.",
      features: [
        "All published scenarios, including advanced",
        "Expanded monthly sessions",
        "Voice practice allowance (where configured)",
        "Detailed evidence-linked reports",
        "Progress trends across sessions",
      ],
    },
  };

const intFromEnv = (value: string | undefined, fallback: number) => {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/** Allowances are configurable via environment variables on the server. */
export function resolvePlanLimits(
  env: Record<string, string | undefined>,
): Record<PlanId, PlanLimits> {
  const d = DEFAULT_PLAN_LIMITS;
  return {
    free: {
      ...d.free,
      monthlySessions: intFromEnv(env.FREE_MONTHLY_SESSIONS, d.free.monthlySessions),
      maxStudentMessagesPerSession: intFromEnv(
        env.FREE_MAX_MESSAGES_PER_SESSION,
        d.free.maxStudentMessagesPerSession,
      ),
      monthlyVoiceMinutes: intFromEnv(env.FREE_MONTHLY_VOICE_MINUTES, d.free.monthlyVoiceMinutes),
    },
    premium: {
      ...d.premium,
      monthlySessions: intFromEnv(env.PREMIUM_MONTHLY_SESSIONS, d.premium.monthlySessions),
      maxStudentMessagesPerSession: intFromEnv(
        env.PREMIUM_MAX_MESSAGES_PER_SESSION,
        d.premium.maxStudentMessagesPerSession,
      ),
      monthlyVoiceMinutes: intFromEnv(
        env.PREMIUM_MONTHLY_VOICE_MINUTES,
        d.premium.monthlyVoiceMinutes,
      ),
    },
  };
}

export interface SubscriptionLike {
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
}

/** "complimentary" = Premium granted by the operator (COMPLIMENTARY_PREMIUM_EMAILS), not billed. */
const ENTITLED_STATUSES = new Set(["active", "trialing", "past_due", "complimentary"]);

export const COMPLIMENTARY_STATUS = "complimentary";

/** Parses a comma/space/semicolon-separated email list, lower-cased and de-duplicated. */
export function parseEmailList(raw: string | undefined): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)),
    ),
  ];
}

/**
 * Server-side plan resolution. Never trust a plan sent by a client.
 * past_due keeps access until the end of the paid period (Stripe retries payment meanwhile).
 */
export function resolvePlan(sub: SubscriptionLike | null | undefined, now = new Date()): PlanId {
  if (!sub) return "free";
  if (sub.plan !== "premium") return "free";
  if (!ENTITLED_STATUSES.has(sub.status)) return "free";
  if (sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() < now.getTime()) return "free";
  return "premium";
}

export function canAccessScenario(limits: PlanLimits, tier: AccessTier): boolean {
  return limits.scenarioAccess === "all" || tier === "free";
}

export interface UsageSnapshot {
  sessionsThisMonth: number;
  voiceSecondsThisMonth: number;
}

export function remainingAllowance(limits: PlanLimits, usage: UsageSnapshot) {
  return {
    sessions: Math.max(0, limits.monthlySessions - usage.sessionsThisMonth),
    voiceSeconds: Math.max(0, limits.monthlyVoiceMinutes * 60 - usage.voiceSecondsThisMonth),
  };
}

export function startOfUtcMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
