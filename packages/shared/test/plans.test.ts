import { describe, expect, it } from "vitest";
import {
  parseEmailList,
  DEFAULT_PLAN_LIMITS,
  canAccessScenario,
  remainingAllowance,
  resolvePlan,
  resolvePlanLimits,
  startOfUtcMonth,
} from "../src";

const now = new Date("2026-11-30T12:00:00Z");
const future = new Date("2026-12-30T12:00:00Z");
const past = new Date("2026-11-01T12:00:00Z");

describe("subscription entitlement checks", () => {
  it("defaults to free with no subscription", () => {
    expect(resolvePlan(null, now)).toBe("free");
  });
  it.each([
    ["active", future, "premium"],
    ["trialing", future, "premium"],
    ["past_due", future, "premium"],
    ["canceled", future, "free"],
    ["incomplete", future, "free"],
    ["unpaid", future, "free"],
    ["active", past, "free"],
  ] as const)("status %s (period end %s) -> %s", (status, end, expected) => {
    expect(resolvePlan({ plan: "premium", status, currentPeriodEnd: end }, now)).toBe(expected);
  });
  it("treats operator-granted complimentary premium as premium with no expiry", () => {
    expect(
      resolvePlan({ plan: "premium", status: "complimentary", currentPeriodEnd: null }, now),
    ).toBe("premium");
  });
  it("parses complimentary email lists", () => {
    expect(parseEmailList(" A@x.co.uk, b@x.co.uk;a@x.co.uk  not-an-email ")).toEqual([
      "a@x.co.uk",
      "b@x.co.uk",
    ]);
    expect(parseEmailList(undefined)).toEqual([]);
  });
  it("does not trust a non-premium plan label even if active", () => {
    expect(resolvePlan({ plan: "free", status: "active", currentPeriodEnd: future }, now)).toBe(
      "free",
    );
  });
  it("gates premium scenarios", () => {
    expect(canAccessScenario(DEFAULT_PLAN_LIMITS.free, "free")).toBe(true);
    expect(canAccessScenario(DEFAULT_PLAN_LIMITS.free, "premium")).toBe(false);
    expect(canAccessScenario(DEFAULT_PLAN_LIMITS.premium, "premium")).toBe(true);
  });
});

describe("usage allowance", () => {
  it("computes remaining allowance and never goes negative", () => {
    expect(
      remainingAllowance(DEFAULT_PLAN_LIMITS.free, {
        sessionsThisMonth: 2,
        voiceSecondsThisMonth: 0,
      }),
    ).toEqual({ sessions: 1, voiceSeconds: 0 });
    expect(
      remainingAllowance(DEFAULT_PLAN_LIMITS.free, {
        sessionsThisMonth: 9,
        voiceSecondsThisMonth: 50,
      }),
    ).toEqual({ sessions: 0, voiceSeconds: 0 });
    expect(
      remainingAllowance(DEFAULT_PLAN_LIMITS.premium, {
        sessionsThisMonth: 0,
        voiceSecondsThisMonth: 600,
      }).voiceSeconds,
    ).toBe(DEFAULT_PLAN_LIMITS.premium.monthlyVoiceMinutes * 60 - 600);
  });
  it("is configurable via environment variables, with safe fallbacks", () => {
    const limits = resolvePlanLimits({
      FREE_MONTHLY_SESSIONS: "5",
      PREMIUM_MONTHLY_VOICE_MINUTES: "30",
      PREMIUM_MONTHLY_SESSIONS: "nonsense",
    });
    expect(limits.free.monthlySessions).toBe(5);
    expect(limits.premium.monthlyVoiceMinutes).toBe(30);
    expect(limits.premium.monthlySessions).toBe(DEFAULT_PLAN_LIMITS.premium.monthlySessions);
  });
  it("never defaults to unlimited voice", () => {
    expect(Number.isFinite(DEFAULT_PLAN_LIMITS.premium.monthlyVoiceMinutes)).toBe(true);
    expect(DEFAULT_PLAN_LIMITS.free.monthlyVoiceMinutes).toBe(0);
  });
  it("starts usage periods at the UTC month boundary", () => {
    expect(startOfUtcMonth(now).toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });
});
