import type { VoiceSessionResponse } from "@psycoach/shared";
import { prisma } from "../db";
import { getEntitlements, getMonthlyUsage } from "../entitlements";
import { notFound } from "../http";
import { logger } from "../logger";
import { getScenarioRuntime } from "../scenarios";
import { parseState } from "../simulation/state";
import { VOICE_DISCLOSURE, getVoiceProvider, type VoiceProvider } from "./provider";

export async function createVoiceSession(
  userId: string,
  sessionId: string,
  providerOverride?: VoiceProvider | null,
): Promise<VoiceSessionResponse> {
  const session = await prisma.session.findFirst({ where: { id: sessionId, userId } });
  if (!session) throw notFound("Session");
  if (session.status !== "ACTIVE")
    return { available: false, reason: "session_not_active", message: "This session has ended." };

  const { config, settings } = await getScenarioRuntime(
    session.scenarioId,
    session.scenarioVersion,
  );
  if (!settings.voiceEnabled) {
    return {
      available: false,
      reason: "scenario_disabled",
      message: "Live voice is switched off for this scenario. Text mode is fully available.",
    };
  }
  const provider = providerOverride !== undefined ? providerOverride : getVoiceProvider();
  if (!provider) {
    return {
      available: false,
      reason: "not_configured",
      message:
        "Live voice is not configured on this server (no voice provider credentials). Text mode is fully available.",
    };
  }
  const ent = await getEntitlements(userId);
  const usage = await getMonthlyUsage(userId);
  const remaining = ent.limits.monthlyVoiceMinutes * 60 - usage.voiceSecondsThisMonth;
  if (remaining <= 0) {
    return {
      available: false,
      reason: "plan_limit",
      message: "You've used your voice allowance for this month. Text mode is still available.",
    };
  }
  try {
    const cred = await provider.createEphemeralSession({
      config,
      state: parseState(session.simulationState, config),
      maxSeconds: remaining,
    });
    logger.info("voice.credential_issued", { sessionId, provider: cred.provider });
    return {
      available: true,
      ...cred,
      remainingVoiceSeconds: remaining,
      disclosure: VOICE_DISCLOSURE,
    };
  } catch (err) {
    logger.warn("voice.provider_error", {
      sessionId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return {
      available: false,
      reason: "provider_error",
      message:
        "The voice provider couldn't start a session. Please use text mode or try again later.",
    };
  }
}

/**
 * Records voice seconds (client-reported, then capped by wall-clock time since the session's
 * last activity and by the remaining allowance). No audio is involved.
 */
export async function recordVoiceUsage(userId: string, sessionId: string, seconds: number) {
  const session = await prisma.session.findFirst({ where: { id: sessionId, userId } });
  if (!session) throw notFound("Session");
  const ent = await getEntitlements(userId);
  const usage = await getMonthlyUsage(userId);
  const remaining = Math.max(0, ent.limits.monthlyVoiceMinutes * 60 - usage.voiceSecondsThisMonth);
  const already = await prisma.usageRecord.aggregate({
    where: { userId, sessionId, usageType: "VOICE_SECONDS" },
    _sum: { quantity: true },
  });
  // Can't report more voice time than has elapsed in this session overall.
  const elapsed =
    Math.ceil((Date.now() - session.startedAt.getTime()) / 1000) - (already._sum.quantity ?? 0);
  const quantity = Math.max(0, Math.min(seconds, elapsed, remaining));
  if (quantity > 0) {
    await prisma.usageRecord.create({
      data: {
        userId,
        sessionId,
        usageType: "VOICE_SECONDS",
        quantity,
        provider: "openai-realtime",
      },
    });
  }
  return { recordedSeconds: quantity, remainingVoiceSeconds: remaining - quantity };
}
