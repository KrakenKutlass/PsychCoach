import {
  ScenarioConfigSchema,
  canAccessScenario,
  filterScenarios,
  type PlanLimits,
  type ScenarioConfig,
  type ScenarioDetailDTO,
  type ScenarioFilters,
  type ScenarioSummaryDTO,
} from "@psycoach/shared";
import type { Scenario } from "@prisma/client";
import { prisma } from "./db";
import { notFound } from "./http";

export interface LoadedScenario {
  row: Scenario;
  config: ScenarioConfig;
}

function parseConfig(raw: unknown): ScenarioConfig {
  return ScenarioConfigSchema.parse(raw);
}

export async function listPublishedScenarios(): Promise<LoadedScenario[]> {
  const rows = await prisma.scenario.findMany({
    where: { published: true },
    orderBy: { createdAt: "asc" },
  });
  const loaded = rows.map((row) => ({ row, config: parseConfig(row.scenarioConfig) }));
  const order = { beginner: 0, intermediate: 1, advanced: 2 } as const;
  return loaded.sort((a, b) => order[a.config.difficulty] - order[b.config.difficulty]);
}

/** Accepts either the database id or the slug. */
export async function getPublishedScenario(idOrSlug: string): Promise<LoadedScenario> {
  const row = await prisma.scenario.findFirst({
    where: { published: true, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
  });
  if (!row) throw notFound("Scenario");
  return { row, config: parseConfig(row.scenarioConfig) };
}

/** Exact config used by a session (immutable version snapshot). */
export async function getScenarioVersionConfig(
  scenarioId: string,
  version: number,
): Promise<ScenarioConfig> {
  const v = await prisma.scenarioVersion.findUnique({
    where: { scenarioId_version: { scenarioId, version } },
  });
  if (!v) throw notFound("Scenario version");
  return parseConfig(v.config);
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
