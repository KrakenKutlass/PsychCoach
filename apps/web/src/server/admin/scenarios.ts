import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import type { AdminPlanVoiceRequest, AdminScenarioSettingsRequest, PlanId } from "@psycoach/shared";
import { prisma } from "../db";
import { planLimits } from "../env";
import { getPlanVoiceSwitches, planVoiceKey } from "../entitlements";
import { HttpError, notFound } from "../http";
import {
  defaultScenarioSettings,
  listAllScenarios,
  parseConfig,
  resolveScenarioSettings,
  type EffectiveScenarioSettings,
} from "../scenarios";
import { audit } from "./service";

const SETTING_KEYS = [
  "accessTier",
  "visible",
  "voiceEnabled",
  "guidedEnabled",
  "ruptureTolerance",
  "feedbackEnabled",
] as const;
type SettingKey = (typeof SETTING_KEYS)[number];

export async function listAdminScenarios() {
  const [scenarios, overrides, counts] = await Promise.all([
    listAllScenarios(),
    prisma.scenarioSettings.findMany(),
    prisma.session.groupBy({ by: ["scenarioId"], _count: { _all: true } }),
  ]);
  return scenarios.map((s) => {
    const raw = parseConfig(s.row.scenarioConfig);
    const o = overrides.find((x) => x.scenarioId === s.row.id) ?? null;
    const changed = Object.fromEntries(
      SETTING_KEYS.map((k) => [k, o !== null && o[k] !== null]),
    ) as Record<SettingKey, boolean>;
    return {
      id: s.row.id,
      slug: s.row.slug,
      title: s.config.title,
      clientName: s.config.clientProfile.name,
      difficulty: s.config.difficulty,
      version: s.row.version,
      /** False when the seed withheld it (sensitive content without professional review). */
      publishable: s.row.published,
      sessionCount: counts.find((c) => c.scenarioId === s.row.id)?._count._all ?? 0,
      settings: s.settings,
      defaults: defaultScenarioSettings(raw, s.row.published),
      changed,
    };
  });
}

export type AdminScenario = Awaited<ReturnType<typeof listAdminScenarios>>[number];

export async function updateScenarioSettings(
  scenarioId: string,
  input: z.output<typeof AdminScenarioSettingsRequest>,
) {
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    include: { settings: true },
  });
  if (!scenario) throw notFound("Scenario");
  if (input.visible === true && !scenario.published) {
    throw new HttpError(
      409,
      "needs_review",
      "This scenario contains sensitive content and has not been professionally reviewed, so it cannot be made visible.",
    );
  }
  const data: Partial<Record<SettingKey, unknown>> = {};
  for (const k of SETTING_KEYS) if (input[k] !== undefined) data[k] = input[k];
  if (Object.keys(data).length === 0) {
    throw new HttpError(400, "no_changes", "No settings were changed.");
  }
  const config = parseConfig(scenario.scenarioConfig);
  const before = resolveScenarioSettings(config, scenario.published, scenario.settings);

  await prisma.$transaction(async (tx) => {
    const saved = await tx.scenarioSettings.upsert({
      where: { scenarioId },
      create: { ...(data as Prisma.ScenarioSettingsUncheckedCreateInput), scenarioId },
      update: data as Prisma.ScenarioSettingsUncheckedUpdateInput,
    });
    const after = resolveScenarioSettings(config, scenario.published, saved);
    const diff = (s: EffectiveScenarioSettings, keys: SettingKey[]) =>
      Object.fromEntries(keys.map((k) => [k, s[k]]));
    const changedKeys = SETTING_KEYS.filter((k) => before[k] !== after[k]);
    await audit(
      "scenario.settings_updated",
      null,
      {
        scenario: scenario.slug,
        before: diff(before, changedKeys),
        after: diff(after, changedKeys),
      },
      input.note,
      tx,
    );
  });
}

export async function getPlanVoiceSettings() {
  const [switches, limits] = [await getPlanVoiceSwitches(), planLimits()];
  const plan = (p: PlanId) => ({
    enabled: switches[p],
    monthlyMinutes: limits[p].monthlyVoiceMinutes,
  });
  return { free: plan("free"), premium: plan("premium") };
}

export async function setPlanVoiceSettings(input: z.output<typeof AdminPlanVoiceRequest>) {
  const before = await getPlanVoiceSwitches();
  await prisma.$transaction(async (tx) => {
    for (const p of ["free", "premium"] as const) {
      await tx.appSetting.upsert({
        where: { key: planVoiceKey(p) },
        create: { key: planVoiceKey(p), value: input[p] },
        update: { value: input[p] },
      });
    }
    await audit(
      "plan.voice_updated",
      null,
      {
        before: { freeVoice: before.free, premiumVoice: before.premium },
        after: { freeVoice: input.free, premiumVoice: input.premium },
      },
      input.note,
      tx,
    );
  });
}
