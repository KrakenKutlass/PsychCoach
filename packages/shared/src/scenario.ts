import { z } from "zod";
import { ASSESSMENT_DIMENSION_KEYS } from "./dimensions";

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export const DifficultySchema = z.enum(DIFFICULTIES);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const THERAPEUTIC_APPROACHES = [
  "cbt-informed",
  "person-centred",
  "integrative",
  "psychodynamic-informed",
  "solution-focused",
] as const;
export const TherapeuticApproachSchema = z.enum(THERAPEUTIC_APPROACHES);
export type TherapeuticApproach = z.infer<typeof TherapeuticApproachSchema>;

export const APPROACH_LABELS: Record<TherapeuticApproach, string> = {
  "cbt-informed": "CBT-informed",
  "person-centred": "Person-centred",
  integrative: "Integrative",
  "psychodynamic-informed": "Psychodynamic-informed",
  "solution-focused": "Solution-focused",
};

/** Adult-only age bands. The MVP contains no child or adolescent scenarios. */
export const AGE_BANDS = ["18-25", "26-39", "40-54", "55+"] as const;
export const AgeBandSchema = z.enum(AGE_BANDS);
export type AgeBand = z.infer<typeof AgeBandSchema>;

export const COMMUNICATION_STYLES = [
  "hesitant",
  "talkative",
  "guarded",
  "expressive",
  "matter-of-fact",
] as const;
export const CommunicationStyleSchema = z.enum(COMMUNICATION_STYLES);
export type CommunicationStyle = z.infer<typeof CommunicationStyleSchema>;

export const ACCESS_TIERS = ["free", "premium"] as const;
export const AccessTierSchema = z.enum(ACCESS_TIERS);
export type AccessTier = z.infer<typeof AccessTierSchema>;

export const DISCLOSURE_TIERS = ["initial", "exploration", "rapport", "withheld"] as const;
export const DisclosureTierSchema = z.enum(DISCLOSURE_TIERS);
export type DisclosureTier = z.infer<typeof DisclosureTierSchema>;

const unit = z.number().min(0).max(1);

export const EmotionalStateSchema = z.object({
  /** How much the fictional client trusts the student (simulation variable). */
  trust: unit,
  /** Willingness to talk about difficult material. */
  openness: unit,
  /** Visible distress level. */
  distress: unit,
  /** Engagement with the conversation. */
  engagement: unit,
  /** Short descriptive label for the starting mood, e.g. "tense but polite". */
  mood: z.string().min(1).max(80),
});
export type EmotionalState = z.infer<typeof EmotionalStateSchema>;

export const StateDynamicsSchema = z.object({
  /** Multiplier on trust gains from supportive responses (0.2 = slow to warm up). */
  trustGainRate: z.number().min(0.05).max(2).default(1),
  /** Multiplier on trust loss after advice-giving, judgement or interrogation. */
  trustLossRate: z.number().min(0.05).max(2).default(1),
  /** Largest change of any variable within one turn, keeping changes gradual. */
  maxDeltaPerTurn: z.number().min(0.01).max(0.3).default(0.08),
  /** Trust needed before "rapport" tier items are eligible. */
  rapportThreshold: unit.default(0.6),
  /** Exploratory turns needed before "exploration" items are eligible. */
  explorationTurns: z.number().int().min(0).max(20).default(2),
  /** Lower/upper bounds keeping the state scenario-plausible. */
  bounds: z
    .object({
      trust: z.tuple([unit, unit]).default([0, 1]),
      openness: z.tuple([unit, unit]).default([0, 1]),
      distress: z.tuple([unit, unit]).default([0, 1]),
      engagement: z.tuple([unit, unit]).default([0, 1]),
    })
    .default({ trust: [0, 1], openness: [0, 1], distress: [0, 1], engagement: [0, 1] }),
});
export type StateDynamics = z.infer<typeof StateDynamicsSchema>;

export const DisclosureItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tier: DisclosureTierSchema,
  topic: z.string().min(1),
  /** Lower-case cue words that make this item relevant when the student explores them. */
  keywords: z.array(z.string().min(2)).min(1),
  /** What the fictional client might say, first person. Used by the offline simulator and as LLM guidance. */
  content: z.string().min(1),
  /** Third-person summary for prompts and post-session debrief. */
  summary: z.string().min(1),
});
export type DisclosureItem = z.infer<typeof DisclosureItemSchema>;

/**
 * How the fictional client relates to the student moment to moment. Simulation rules only:
 * "leaving" is the final warning; "left" ends the session.
 */
export const CLIENT_STANCES = ["settled", "uneasy", "irritated", "leaving", "left"] as const;
export const ClientStanceSchema = z.enum(CLIENT_STANCES);
export type ClientStance = z.infer<typeof ClientStanceSchema>;

/**
 * How readily this fictional client may walk out after sustained unhelpful responses.
 * "off" = the client may become frustrated and withdraw but never ends the session.
 */
export const RUPTURE_TOLERANCES = ["off", "high", "medium", "low"] as const;
export const RuptureToleranceSchema = z.enum(RUPTURE_TOLERANCES);
export type RuptureTolerance = z.infer<typeof RuptureToleranceSchema>;

const lines = z.array(z.string().min(1)).min(1);

export const RuptureSchema = z.object({
  tolerance: RuptureToleranceSchema,
  /** Frustration at the start of the session (0-1); a referred, reluctant client may start higher. */
  startingFrustration: unit.default(0.1),
  /** Things the client says as frustration builds (used by the offline simulator; guidance for AI). */
  warningLines: z.object({ uneasy: lines, irritated: lines, leaving: lines }),
  /** Said when the client walks out. Firm, never abusive or threatening. */
  exitLines: lines,
  /** Said when the student repairs the relationship after a strain. */
  repairResponses: lines,
});
export type RuptureConfig = z.infer<typeof RuptureSchema>;

/** Short stage directions shown in [brackets], e.g. "folds arms". No brackets in the data. */
export const NonverbalCuesSchema = z.object({
  settled: lines,
  warming: lines,
  uneasy: lines,
  irritated: lines,
  leaving: lines,
});
export type NonverbalCues = z.infer<typeof NonverbalCuesSchema>;

const DEFAULT_RUPTURE: z.input<typeof RuptureSchema> = {
  tolerance: "off",
  startingFrustration: 0.1,
  warningLines: {
    uneasy: ["I'm not sure this is helping."],
    irritated: ["I don't really see the point of this."],
    leaving: ["I think I might just go."],
  },
  exitLines: ["I'm going to leave it there for today."],
  repairResponses: ["Okay. Thanks for saying that."],
};

const DEFAULT_CUES: NonverbalCues = {
  settled: ["nods"],
  warming: ["relaxes a little"],
  uneasy: ["shifts in their seat"],
  irritated: ["folds arms"],
  leaving: ["glances at the door"],
};

export const MockDialogueSchema = z.object({
  openers: z.array(z.string()).min(1),
  neutral: z.array(z.string()).min(1),
  feltHeard: z.array(z.string()).min(1),
  adviceResponse: z.array(z.string()).min(1),
  defensive: z.array(z.string()).min(1),
  closedAnswer: z.array(z.string()).min(1),
  closing: z.array(z.string()).min(1),
  unsure: z.array(z.string()).min(1),
});

export const LearningObjectiveSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
  description: z.string().min(1),
  dimension: z.enum(ASSESSMENT_DIMENSION_KEYS),
});
export type LearningObjective = z.infer<typeof LearningObjectiveSchema>;

export const RubricDimensionNoteSchema = z.object({
  whyItMatters: z.string().min(1),
  lookFor: z.array(z.string()).min(1),
  alternatives: z.array(z.string()).min(1),
  practiceObjective: z.string().min(1),
});

export const AssessmentRubricSchema = z.object({
  focusDimensions: z.array(z.enum(ASSESSMENT_DIMENSION_KEYS)).min(1),
  dimensionNotes: z.partialRecord(z.enum(ASSESSMENT_DIMENSION_KEYS), RubricDimensionNoteSchema),
  riskAwarenessRelevant: z.boolean(),
  /** Phrases that indicate the student considered scope, referral or wider support. */
  scopeCues: z.array(z.string()).default([]),
});
export type AssessmentRubric = z.infer<typeof AssessmentRubricSchema>;

export const SafetyNotesSchema = z.object({
  contentNotes: z.array(z.string()),
  outOfScope: z.array(z.string()),
  /**
   * Reserved for future scenarios touching self-harm, suicide, abuse or immediate danger.
   * Such scenarios must not be published unless reviewed by qualified professionals.
   */
  sensitiveContent: z.boolean(),
  professionalReview: z.object({ reviewed: z.boolean(), reviewer: z.string().optional() }),
  simulatorBoundaries: z.array(z.string()),
});

export const ClientProfileSchema = z.object({
  /** Clearly fictional first name. */
  name: z.string().min(1),
  age: z.number().int().min(18).max(99),
  ageBand: AgeBandSchema,
  pronouns: z.string().min(1),
  occupation: z.string().min(1),
  background: z.string().min(1),
  communicationStyle: CommunicationStyleSchema,
  personality: z.array(z.string()).min(1),
  avatar: z.object({ initials: z.string().min(1).max(3), hue: z.number().int().min(0).max(360) }),
});

export const ScenarioConfigSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().min(3),
    summary: z.string().min(10),
    category: z.string().min(1),
    difficulty: DifficultySchema,
    estimatedDurationMinutes: z.number().int().min(5).max(90),
    approaches: z.array(TherapeuticApproachSchema).min(1),
    accessTier: AccessTierSchema,
    briefing: z.string().min(20),
    clientProfile: ClientProfileSchema,
    presentingIssue: z.object({
      label: z.string().min(1),
      tags: z.array(z.string().min(1)).min(1),
      description: z.string().min(1),
    }),
    /** Never shown to students before the session ends. */
    hiddenBackground: z.string().min(1),
    emotionalStartingState: EmotionalStateSchema,
    stateDynamics: StateDynamicsSchema.default({
      trustGainRate: 1,
      trustLossRate: 1,
      maxDeltaPerTurn: 0.08,
      rapportThreshold: 0.6,
      explorationTurns: 2,
      bounds: { trust: [0, 1], openness: [0, 1], distress: [0, 1], engagement: [0, 1] },
    }),
    disclosureMap: z.array(DisclosureItemSchema).min(3),
    interactionGuidance: z.object({
      speechStyle: z.string().min(1),
      roleplayNotes: z.array(z.string()).min(1),
      avoid: z.array(z.string()),
    }),
    mockDialogue: MockDialogueSchema,
    rupture: RuptureSchema.default(DEFAULT_RUPTURE as z.output<typeof RuptureSchema>),
    nonverbalCues: NonverbalCuesSchema.default(DEFAULT_CUES),
    learningObjectives: z.array(LearningObjectiveSchema).min(1),
    assessmentRubric: AssessmentRubricSchema,
    safetyNotes: SafetyNotesSchema,
  })
  .superRefine((cfg, ctx) => {
    const ids = new Set<string>();
    for (const item of cfg.disclosureMap) {
      if (ids.has(item.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate disclosure id ${item.id}` });
      }
      ids.add(item.id);
    }
    if (!cfg.disclosureMap.some((d) => d.tier === "initial")) {
      ctx.addIssue({ code: "custom", message: "At least one initial disclosure is required" });
    }
    if (cfg.safetyNotes.sensitiveContent && !cfg.safetyNotes.professionalReview.reviewed) {
      ctx.addIssue({
        code: "custom",
        message: "Scenarios with sensitive content require recorded professional review",
      });
    }
    const ageBandOk =
      (cfg.clientProfile.ageBand === "18-25" && cfg.clientProfile.age <= 25) ||
      (cfg.clientProfile.ageBand === "26-39" &&
        cfg.clientProfile.age >= 26 &&
        cfg.clientProfile.age <= 39) ||
      (cfg.clientProfile.ageBand === "40-54" &&
        cfg.clientProfile.age >= 40 &&
        cfg.clientProfile.age <= 54) ||
      (cfg.clientProfile.ageBand === "55+" && cfg.clientProfile.age >= 55);
    if (!ageBandOk) {
      ctx.addIssue({ code: "custom", message: "clientProfile.ageBand does not match age" });
    }
  });
export type ScenarioConfig = z.infer<typeof ScenarioConfigSchema>;
export type ScenarioConfigInput = z.input<typeof ScenarioConfigSchema>;

/* ------------------------------------------------------------------ */
/* Filtering                                                           */
/* ------------------------------------------------------------------ */

export const ScenarioFiltersSchema = z.object({
  approach: TherapeuticApproachSchema.optional(),
  difficulty: DifficultySchema.optional(),
  issue: z.string().max(60).optional(),
  ageBand: AgeBandSchema.optional(),
  communicationStyle: CommunicationStyleSchema.optional(),
  objective: z.enum(ASSESSMENT_DIMENSION_KEYS).optional(),
  q: z.string().max(80).optional(),
});
export type ScenarioFilters = z.infer<typeof ScenarioFiltersSchema>;

/** Minimal shape needed for filtering, so it can run on configs or DTOs. */
export interface FilterableScenario {
  title: string;
  summary: string;
  difficulty: Difficulty;
  approaches: TherapeuticApproach[];
  presentingIssue: { label: string; tags: string[] };
  clientProfile: { ageBand: AgeBand; communicationStyle: CommunicationStyle };
  learningObjectives: { dimension: string; label: string }[];
}

export function filterScenarios<T extends FilterableScenario>(
  scenarios: T[],
  filters: ScenarioFilters,
): T[] {
  const issue = filters.issue?.trim().toLowerCase();
  const q = filters.q?.trim().toLowerCase();
  return scenarios.filter((s) => {
    if (filters.approach && !s.approaches.includes(filters.approach)) return false;
    if (filters.difficulty && s.difficulty !== filters.difficulty) return false;
    if (filters.ageBand && s.clientProfile.ageBand !== filters.ageBand) return false;
    if (
      filters.communicationStyle &&
      s.clientProfile.communicationStyle !== filters.communicationStyle
    )
      return false;
    if (filters.objective && !s.learningObjectives.some((o) => o.dimension === filters.objective))
      return false;
    if (issue) {
      const haystack = [s.presentingIssue.label, ...s.presentingIssue.tags].join(" ").toLowerCase();
      if (!haystack.includes(issue)) return false;
    }
    if (q) {
      const haystack = [
        s.title,
        s.summary,
        s.presentingIssue.label,
        ...s.learningObjectives.map((o) => o.label),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function listIssueTags(scenarios: FilterableScenario[]): string[] {
  return [...new Set(scenarios.flatMap((s) => s.presentingIssue.tags))].sort();
}
