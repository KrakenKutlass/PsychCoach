export const ASSESSMENT_DIMENSION_KEYS = [
  "empathy_validation",
  "active_listening",
  "questioning",
  "exploration_clarification",
  "rapport_collaboration",
  "boundaries_professionalism",
  "therapeutic_reasoning",
  "reflection_uncertainty",
  "risk_awareness",
] as const;

export type AssessmentDimensionKey = (typeof ASSESSMENT_DIMENSION_KEYS)[number];

export const DIMENSION_LABELS: Record<AssessmentDimensionKey, string> = {
  empathy_validation: "Empathy and validation",
  active_listening: "Active listening",
  questioning: "Open and closed questioning",
  exploration_clarification: "Exploration and clarification",
  rapport_collaboration: "Rapport and collaboration",
  boundaries_professionalism: "Boundaries and professional communication",
  therapeutic_reasoning: "Therapeutic reasoning in context",
  reflection_uncertainty: "Reflection and recognition of uncertainty",
  risk_awareness: "Risk and scope awareness",
};

/**
 * Qualitative educational indicators. Deliberately coarse: they describe what was observable
 * in one transcript and are not scores of clinical competence.
 */
export const INDICATORS = [
  "insufficient_evidence",
  "emerging",
  "developing",
  "consistent",
] as const;
export type Indicator = (typeof INDICATORS)[number];

export const INDICATOR_LABELS: Record<Indicator, string> = {
  insufficient_evidence: "Not enough evidence",
  emerging: "Emerging",
  developing: "Developing",
  consistent: "Consistently observed",
};

export const INDICATOR_DESCRIPTIONS: Record<Indicator, string> = {
  insufficient_evidence: "The transcript did not contain enough material to comment on this.",
  emerging: "Some early or occasional signs were observed; there is room to build on them.",
  developing: "Observed several times, with some missed opportunities.",
  consistent: "Observed throughout the conversation in this session.",
};
