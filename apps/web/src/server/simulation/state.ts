import { z } from "zod";
import {
  ClientStanceSchema,
  type ClientStance,
  type DisclosureItem,
  type RuptureTolerance,
  type ScenarioConfig,
} from "@psycoach/shared";
import { isExploratory, type UtteranceAnalysis } from "./analysis";

export const SIMULATION_ENGINE_VERSION = 2;

export const TimelinePointSchema = z.object({
  turn: z.number().int(),
  /** Sequence number of the student message that produced this state. */
  sequenceNumber: z.number().int().nullable(),
  trust: z.number(),
  frustration: z.number(),
  stance: ClientStanceSchema,
  repaired: z.boolean().default(false),
});
export type TimelinePoint = z.infer<typeof TimelinePointSchema>;

/** v1 states (before rupture support) parse with defaults for the new fields. */
export const SimulationStateSchema = z.object({
  engineVersion: z.number().int(),
  emotion: z.object({
    trust: z.number(),
    openness: z.number(),
    distress: z.number(),
    engagement: z.number(),
  }),
  studentTurns: z.number().int(),
  exploratoryTurns: z.number().int(),
  disclosed: z.array(z.string()),
  lastDisclosureTurn: z.number().int(),
  /** Recent line keys to avoid repeating the same canned line in the offline simulator. */
  recentLines: z.array(z.string()).max(6),
  /** Frustration with the student (0-1), separate from distress. Drives rupture and walk-out. */
  frustration: z.number().default(0.1),
  stance: ClientStanceSchema.default("settled"),
  /** True when the student's latest turn repaired a strained relationship. */
  repairedThisTurn: z.boolean().default(false),
  timeline: z.array(TimelinePointSchema).default([]),
});
export type SimulationState = z.infer<typeof SimulationStateSchema>;

export function initialState(config: ScenarioConfig): SimulationState {
  const s = config.emotionalStartingState;
  return {
    engineVersion: SIMULATION_ENGINE_VERSION,
    emotion: {
      trust: s.trust,
      openness: s.openness,
      distress: s.distress,
      engagement: s.engagement,
    },
    studentTurns: 0,
    exploratoryTurns: 0,
    disclosed: [],
    lastDisclosureTurn: 0,
    recentLines: [],
    frustration: config.rupture.startingFrustration,
    stance: stanceFor(config.rupture.startingFrustration, config.rupture.tolerance),
    repairedThisTurn: false,
    timeline: [],
  };
}

/** Frustration thresholds for each stance (simulation rules, not claims about real people). */
export const STANCE_THRESHOLDS = { uneasy: 0.3, irritated: 0.5, leaving: 0.68 } as const;

const TOLERANCE_SENSITIVITY: Record<RuptureTolerance, number> = {
  off: 0.7,
  high: 0.7,
  medium: 1,
  low: 1.35,
};

export function stanceFor(frustration: number, tolerance: RuptureTolerance): ClientStance {
  if (frustration >= STANCE_THRESHOLDS.leaving)
    return tolerance === "off" ? "irritated" : "leaving";
  if (frustration >= STANCE_THRESHOLDS.irritated) return "irritated";
  if (frustration >= STANCE_THRESHOLDS.uneasy) return "uneasy";
  return "settled";
}

const STRAINED: ClientStance[] = ["uneasy", "irritated", "leaving"];

export function parseState(raw: unknown, config: ScenarioConfig): SimulationState {
  const parsed = SimulationStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : initialState(config);
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));
const limit = (delta: number, max: number) => Math.max(-max, Math.min(max, delta));

/** Deterministic small jitter in [-1, 1] so identical phrases don't always have identical effects. */
export function jitter(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

/**
 * Updates the structured emotional state after one student turn. Changes are bounded per turn
 * and by scenario bounds, so the fictional client shifts gradually and plausibly. There is no
 * phrase that guarantees the client "opens up".
 */
export function updateState(
  state: SimulationState,
  analysis: UtteranceAnalysis,
  config: ScenarioConfig,
  seed: string,
): SimulationState {
  const f = analysis.features;
  const d = config.stateDynamics;
  const b = d.bounds;

  const supportive =
    (f.empathic ? 1 : 0) +
    (f.reflective ? 0.8 : 0) +
    (f.summarising ? 0.6 : 0) +
    (f.collaborative ? 0.6 : 0) +
    (f.openQuestion && !f.stackedQuestions ? 0.4 : 0) +
    (f.feelingQuestion ? 0.3 : 0) +
    (f.tentative ? 0.3 : 0) +
    (f.checkingUnderstanding ? 0.4 : 0) +
    (f.contracting && state.studentTurns < 3 ? 0.5 : 0) +
    (f.greeting && state.studentTurns === 0 ? 0.3 : 0) +
    (f.repair ? 0.8 : 0);

  const unhelpful =
    (f.judgemental ? 1.3 : 0) +
    (f.advice ? (state.studentTurns < 4 ? 1 : 0.6) : 0) +
    (f.stackedQuestions ? 0.5 : 0) +
    (f.whyQuestion ? 0.2 : 0) +
    (f.closedQuestion && !f.openQuestion && !f.reflective && !f.empathic ? 0.15 : 0) +
    (f.selfDisclosure ? 0.4 : 0) +
    (f.prematureReassurance ? 0.35 : 0) +
    (f.definitiveFormulation ? 0.6 : 0);

  const noise = jitter(seed) * 0.012;
  const max = d.maxDeltaPerTurn;
  const e = state.emotion;

  const trustDelta = limit(
    supportive * 0.045 * d.trustGainRate - unhelpful * 0.06 * d.trustLossRate + noise,
    max,
  );
  const trust = clamp(e.trust + trustDelta, b.trust);
  const openness = clamp(
    e.openness +
      limit((trust - e.openness) * 0.35 + (isExploratory(analysis) ? 0.015 : -0.01), max),
    b.openness,
  );
  const distress = clamp(
    e.distress +
      limit(
        (f.empathic ? -0.03 : 0) + (f.judgemental ? 0.05 : 0) + (f.advice ? 0.02 : 0) + noise / 2,
        max,
      ),
    b.distress,
  );
  const engagement = clamp(
    e.engagement +
      limit(
        (f.openQuestion || f.reflective || f.empathic ? 0.03 : 0) -
          (f.advice ? 0.03 : 0) -
          (f.judgemental ? 0.06 : 0) -
          (analysis.wordCount <= 2 ? 0.02 : 0),
        max,
      ),
    b.engagement,
  );

  // Frustration: rises with dismissive or directive responses, eases with empathy and especially
  // with explicit repair. It can move faster than trust (anger flares) but is still capped.
  const tolerance = config.rupture.tolerance;
  const provoke =
    (f.judgemental ? 0.22 : 0) +
    (f.advice ? (state.studentTurns < 4 ? 0.09 : 0.06) : 0) +
    (f.definitiveFormulation ? 0.1 : 0) +
    (f.stackedQuestions ? 0.05 : 0) +
    (f.prematureReassurance ? 0.04 : 0) +
    (f.selfDisclosure ? 0.04 : 0) +
    (f.whyQuestion ? 0.02 : 0);
  const soothe =
    (f.repair ? 0.25 : 0) +
    (f.empathic ? 0.06 : 0) +
    (f.reflective ? 0.04 : 0) +
    (f.collaborative ? 0.05 : 0) +
    (f.checkingUnderstanding ? 0.04 : 0) +
    (provoke === 0 ? 0.02 : 0); // slow natural easing
  let frustration = Math.min(
    1,
    Math.max(
      0,
      state.frustration + limit(provoke * TOLERANCE_SENSITIVITY[tolerance] - soothe, 0.3),
    ),
  );
  if (tolerance === "off") frustration = Math.min(frustration, STANCE_THRESHOLDS.leaving - 0.01);
  let stance = stanceFor(frustration, tolerance);
  // Walking out needs a final warning first: only a client already "leaving" can leave, and only
  // if the student's next turn didn't bring frustration back down.
  if (state.stance === "leaving" && stance === "leaving") stance = "left";
  const repairedThisTurn = f.repair && STRAINED.includes(state.stance);

  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    ...state,
    frustration: round(frustration),
    stance,
    repairedThisTurn,
    emotion: {
      trust: round(trust),
      openness: round(openness),
      distress: round(distress),
      engagement: round(engagement),
    },
    studentTurns: state.studentTurns + 1,
    exploratoryTurns: state.exploratoryTurns + (isExploratory(analysis) ? 1 : 0),
  };
}

export function keywordScore(item: DisclosureItem, lowerText: string): number {
  return item.keywords.reduce((n, k) => (lowerText.includes(k.toLowerCase()) ? n + 1 : n), 0);
}

/**
 * Disclosure eligibility rules (simulation rules, not claims about real people):
 * - initial: always available
 * - exploration: after enough exploratory turns, or when the student asks about the topic
 * - rapport: once trust and openness reach the scenario's rapport threshold
 * - withheld: only with high trust AND a directly relevant question; may stay undisclosed
 */
export function isEligible(
  item: DisclosureItem,
  state: SimulationState,
  config: ScenarioConfig,
  lowerText: string,
) {
  const d = config.stateDynamics;
  const { trust, openness } = state.emotion;
  const matched = keywordScore(item, lowerText) > 0;
  switch (item.tier) {
    case "initial":
      return true;
    case "exploration":
      return state.exploratoryTurns >= d.explorationTurns || (matched && openness >= 0.3);
    case "rapport":
      return trust >= d.rapportThreshold && openness >= d.rapportThreshold - 0.12;
    case "withheld":
      return matched && trust >= Math.min(0.9, d.rapportThreshold + 0.15);
  }
}

export interface DisclosurePartition {
  eligible: DisclosureItem[];
  locked: DisclosureItem[];
  disclosed: DisclosureItem[];
}

export function partitionDisclosures(
  state: SimulationState,
  config: ScenarioConfig,
  lowerText: string,
): DisclosurePartition {
  const disclosedSet = new Set(state.disclosed);
  const out: DisclosurePartition = { eligible: [], locked: [], disclosed: [] };
  for (const item of config.disclosureMap) {
    if (disclosedSet.has(item.id)) out.disclosed.push(item);
    else if (isEligible(item, state, config, lowerText)) out.eligible.push(item);
    else out.locked.push(item);
  }
  return out;
}

export function moodDescription(state: SimulationState): string {
  const { trust, openness, distress, engagement } = state.emotion;
  const parts = [
    trust < 0.3
      ? "wary"
      : trust < 0.55
        ? "cautiously engaged"
        : trust < 0.75
          ? "fairly trusting"
          : "trusting",
    openness < 0.3
      ? "guarded about details"
      : openness < 0.6
        ? "willing to share some things"
        : "open",
    distress > 0.65
      ? "visibly distressed"
      : distress > 0.4
        ? "somewhat distressed"
        : "fairly settled",
    engagement < 0.35 ? "low energy in the conversation" : "engaged",
  ];
  return parts.join(", ");
}

/** Records the post-turn state against the student message that produced it. */
export function withTimelinePoint(
  state: SimulationState,
  sequenceNumber: number | null,
): SimulationState {
  const point: TimelinePoint = {
    turn: state.studentTurns,
    sequenceNumber,
    trust: state.emotion.trust,
    frustration: state.frustration,
    stance: state.stance,
    repaired: state.repairedThisTurn,
  };
  return { ...state, timeline: [...state.timeline, point].slice(-200) };
}
