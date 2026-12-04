import {
  RuptureToleranceSchema,
  ScenarioConfigSchema,
  canAccessScenario,
  filterScenarios,
  type AccessTier,
  type PlanLimits,
  type RuptureTolerance,
  type ScenarioConfig,
  type ScenarioDetailDTO,
  type ScenarioFilters,
  type ScenarioSummaryDTO,
} from "@psycoach/shared";
import type { Scenario, ScenarioSettings } from "@prisma/client";
import { prisma } from "./db";
import { notFound } from "./http";

/** How a scenario is offered, after admin panel settings are applied to the file's defaults. */
export interface EffectiveScenarioSettings {
  accessTier: AccessTier;
  /** Published by the seed (passed safety checks) and not hidden by an admin. */
  visible: boolean;
  voiceEnabled: boolean;
  guidedEnabled: boolean;
  ruptureTolerance: RuptureTolerance;
  feedbackEnabled: boolean;
}

export interface LoadedScenario {
  row: Scenario;
  /** Scenario config with the admin access tier and walk-out setting applied. */
  config: ScenarioConfig;
  settings: EffectiveScenarioSettings;
}

export function parseConfig(raw: unknown): ScenarioConfig {
  return ScenarioConfigSchema.parse(raw);
}

/** The scenario file's own defaults, before any admin changes. */
export function defaultScenarioSettings(
  config: ScenarioConfig,
  published: boolean,
): EffectiveScenarioSettings {
  return {
    accessTier: config.accessTier,
    visible: published,
    voiceEnabled: true,
    // The opt-in guided practice indicator is offered on beginner scenarios by default.
    guidedEnabled: config.difficulty === "beginner",
    ruptureTolerance: config.rupture.tolerance,
    feedbackEnabled: true,
  };
}

export function resolveScenarioSettings(
  config: ScenarioConfig,
  published: boolean,
  o: ScenarioSettings | null | undefined,
): EffectiveScenarioSettings {
  const d = defaultScenarioSettings(config, published);
  const tolerance = RuptureToleranceSchema.safeParse(o?.ruptureTolerance);
  return {
    accessTier:
      o?.accessTier === "free" || o?.accessTier === "premium" ? o.accessTier : d.accessTier,
    // Admins can hide a scenario but never publish one the seed withheld for safety review.
    visible: published && (o?.visible ?? true),
    voiceEnabled: o?.voiceEnabled ?? d.voiceEnabled,
    guidedEnabled: o?.guidedEnabled ?? d.guidedEnabled,
    ruptureTolerance: tolerance.success ? tolerance.data : d.ruptureTolerance,
    feedbackEnabled: o?.feedbackEnabled ?? d.feedbackEnabled,
  };
}

/** Applies the settings that live inside the scenario config (access tier and walk-outs). */
function applySettings(config: ScenarioConfig, s: EffectiveScenarioSettings): ScenarioConfig {
  return {
    ...config,
    accessTier: s.accessTier,
    rupture: { ...config.rupture, tolerance: s.ruptureTolerance },
  };
}

function load(row: Scenario & { settings: ScenarioSettings | null }): LoadedScenario {
  const raw = parseConfig(row.scenarioConfig);
  const settings = resolveScenarioSettings(raw, row.published, row.settings);
  const { settings: _omit, ...plainRow } = row;
  return { row: plainRow, config: applySettings(raw, settings), settings };
}

const DIFFICULTY_ORDER = { beginner: 0, intermediate: 1, advanced: 2 } as const;

/** Every scenario, including hidden ones (admin panel). */
export async function listAllScenarios(): Promise<LoadedScenario[]> {
  const rows = await prisma.scenario.findMany({
    include: { settings: true },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .map(load)
    .sort((a, b) => DIFFICULTY_ORDER[a.config.difficulty] - DIFFICULTY_ORDER[b.config.difficulty]);
}

export async function listPublishedScenarios(): Promise<LoadedScenario[]> {
  return (await listAllScenarios()).filter((s) => s.settings.visible);
}

/** Accepts either the database id or the slug. */
export async function getPublishedScenario(idOrSlug: string): Promise<LoadedScenario> {
  const row = await prisma.scenario.findFirst({
    where: { published: true, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: { settings: true },
  });
  const loaded = row ? load(row) : null;
  if (!loaded?.settings.visible) throw notFound("Scenario");
  return loaded;
}

/**
 * The config and settings used by a session: its immutable version snapshot, with the current
 * admin settings applied. Settings changed in the admin panel take effect in live sessions.
 */
export async function getScenarioRuntime(
  scenarioId: string,
  version: number,
): Promise<{ config: ScenarioConfig; settings: EffectiveScenarioSettings }> {
  const [v, scenario] = await Promise.all([
    prisma.scenarioVersion.findUnique({ where: { scenarioId_version: { scenarioId, version } } }),
    prisma.scenario.findUnique({
      where: { id: scenarioId },
      select: { published: true, settings: true },
    }),
  ]);
  if (!v || !scenario) throw notFound("Scenario version");
  const raw = parseConfig(v.config);
  const settings = resolveScenarioSettings(raw, scenario.published, scenario.settings);
  return { config: applySettings(raw, settings), settings };
}

export async function getScenarioVersionConfig(
  scenarioId: string,
  version: number,
): Promise<ScenarioConfig> {
  return (await getScenarioRuntime(scenarioId, version)).config;
}

export function toSummaryDTO(s: LoadedScenario, limits: PlanLimits | null): ScenarioSummaryDTO {
  const c = s.config;
  return {
    id: s.row.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    category: c.category,
    difficulty: c.difficulty,
    estimatedDurationMinutes: c.estimatedDurationMinutes,
    approaches: c.approaches,
    accessTier: c.accessTier,
    locked: limits ? !canAccessScenario(limits, c.accessTier) : c.accessTier !== "free",
    version: s.row.version,
    presentingIssue: { label: c.presentingIssue.label, tags: c.presentingIssue.tags },
    clientProfile: {
      name: c.clientProfile.name,
      age: c.clientProfile.age,
      ageBand: c.clientProfile.ageBand,
      pronouns: c.clientProfile.pronouns,
      occupation: c.clientProfile.occupation,
      communicationStyle: c.clientProfile.communicationStyle,
      avatar: c.clientProfile.avatar,
    },
    learningObjectives: c.learningObjectives,
  };
}

/** Student-facing detail. Never includes hiddenBackground or the disclosure map. */
export function toDetailDTO(s: LoadedScenario, limits: PlanLimits | null): ScenarioDetailDTO {
  const c = s.config;
  const summary = toSummaryDTO(s, limits);
  return {
    ...summary,
    briefing: c.briefing,
    presentingIssue: { ...summary.presentingIssue, description: c.presentingIssue.description },
    clientProfile: {
      ...summary.clientProfile,
      background: c.clientProfile.background,
      personality: c.clientProfile.personality,
    },
    focusDimensions: c.assessmentRubric.focusDimensions,
    contentNotes: c.safetyNotes.contentNotes,
    voiceEnabled: s.settings.voiceEnabled,
  };
}

export async function listScenarioDTOs(filters: ScenarioFilters, limits: PlanLimits | null) {
  const all = await listPublishedScenarios();
  const filtered = filterScenarios(
    all.map((s) => ({ ...s, ...s.config })),
    filters,
  );
  return filtered.map((s) => toSummaryDTO(s, limits));
}
