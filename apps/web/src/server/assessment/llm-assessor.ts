import { z } from "zod";
import {
  ASSESSMENT_DIMENSION_KEYS,
  ASSESSMENT_SCHEMA_VERSION,
  AssessmentReportSchema,
  DIMENSION_LABELS,
  FEEDBACK_DISCLAIMER,
  INDICATORS,
  verifyEvidence,
  type AssessmentReport,
  type ScenarioConfig,
  type TranscriptMessageRef,
} from "@psycoach/shared";
import { extractJson, type TextProvider } from "../ai/providers";
import type { SessionOutcome } from "./mock-assessor";

/** Shape the model is asked to return; server fills metadata and re-validates the final report. */
const LlmAssessmentSchema = z.object({
  evidenceSufficiency: z.enum(["insufficient", "limited", "adequate"]),
  summary: z.string().min(1),
  highlights: z.array(z.string()).max(5).default([]),
  dimensions: z
    .array(
      z.object({
        key: z.enum(ASSESSMENT_DIMENSION_KEYS),
        relevance: z.enum(["focus", "supporting"]),
        indicator: z.enum(INDICATORS),
        observed: z.array(z.string()).max(8).default([]),
        interpretation: z.string().default(""),
        evidence: z
          .array(
            z.object({
              messageId: z.string(),
              sequenceNumber: z.number().int(),
              quote: z.string().min(1).max(600),
              note: z.string().max(200).optional(),
              kind: z.enum(["strength", "opportunity", "context"]).default("context"),
            }),
          )
          .max(6)
          .default([]),
        whyItMatters: z.string().min(1),
        strengths: z.array(z.string()).max(5).default([]),
        opportunities: z.array(z.string()).max(5).default([]),
        alternatives: z.array(z.string()).max(5).default([]),
        practiceObjective: z.string().min(1),
      }),
    )
    .min(1),
  reflectiveQuestions: z.array(z.string()).max(6).default([]),
  limitations: z.array(z.string()).default([]),
});

export function buildAssessorPrompt(config: ScenarioConfig, outcome?: SessionOutcome): string {
  const rubric = config.assessmentRubric;
  const strained = outcome?.timeline.filter((t) => t.stance !== "settled") ?? [];
  const repaired = outcome?.timeline.filter((t) => t.repaired) ?? [];
  return [
    ...(outcome
      ? [
          `Session outcome: ${outcome.endedByClient ? `the fictional client WALKED OUT (ended the session early)` : "the student ended the session"}.`,
          strained.length
            ? `The simulated relationship became strained after student messages ${strained.map((t) => `#${t.sequenceNumber}`).join(", ")}${repaired.length ? `; repair attempts at ${repaired.map((t) => `#${t.sequenceNumber}`).join(", ")}` : ""}.`
            : "The simulated relationship did not become strained.",
          "Where relevant, address rupture and repair within rapport_collaboration (what preceded the strain, any repair attempts, alternatives), supportively and with evidence. A walk-out is a learning moment, not a failure verdict.",
          "",
        ]
      : []),
    "You are an educational assessor for PsychCoach, a counselling-skills TRAINING simulation for adult students. The client in the transcript is FICTIONAL and AI-simulated.",
    "Evaluate only observable evidence in the student's messages. Do not speculate about the student's intentions or personality.",
    "",
    "Rules:",
    "- Every indicator other than insufficient_evidence MUST cite at least one evidence item.",
    "- Evidence quotes MUST be copied verbatim from the referenced message (messageId and sequenceNumber must match). Never invent or paraphrase quotes.",
    "- Distinguish 'observed' (factual description of what the student did) from 'interpretation' (tentative reading of why it may matter).",
    "- Acknowledge uncertainty and that different therapeutic approaches legitimately differ; do not treat one school as universally correct.",
    "- Do not claim to measure clinical competence or readiness to practise. No numeric scores.",
    "- If evidence is insufficient, use indicator insufficient_evidence and say so.",
    "- Tone: supportive, specific, educational, never shaming.",
    "",
    `Scenario: ${config.title} (${config.difficulty}; approaches: ${config.approaches.join(", ")}).`,
    `Learning objectives: ${config.learningObjectives.map((o) => `${o.label} — ${o.description}`).join("; ")}`,
    `Focus dimensions: ${rubric.focusDimensions.map((k) => `${k} (${DIMENSION_LABELS[k]})`).join(", ")}.`,
    `Risk/scope awareness relevant: ${rubric.riskAwarenessRelevant ? "yes" : "only if raised"}.`,
    "Rubric notes:",
    ...Object.entries(rubric.dimensionNotes).map(
      ([k, v]) =>
        `- ${k}: why it matters: ${v.whyItMatters}; look for: ${v.lookFor.join(", ")}; example alternatives: ${v.alternatives.join(" | ")}`,
    ),
    `Client background (revealed for debrief only): ${config.hiddenBackground}`,
    "",
    `Indicators: ${INDICATORS.join(", ")}. Dimension keys: ${ASSESSMENT_DIMENSION_KEYS.join(", ")}.`,
    "Include every focus dimension, plus other dimensions only where there is evidence.",
    'Return JSON: {"evidenceSufficiency": "...", "summary": "...", "highlights": [...], "dimensions": [{"key","relevance":"focus|supporting","indicator","observed":[],"interpretation","evidence":[{"messageId","sequenceNumber","quote","note","kind":"strength|opportunity|context"}],"whyItMatters","strengths":[],"opportunities":[],"alternatives":[],"practiceObjective"}], "reflectiveQuestions": [...], "limitations": [...]}',
  ].join("\n");
}

export function formatTranscript(transcript: TranscriptMessageRef[]): string {
  return transcript
    .filter((m) => m.speaker !== "SYSTEM")
    .map(
      (m) =>
        `[messageId=${m.id} seq=${m.sequenceNumber} speaker=${m.speaker === "STUDENT" ? "student" : "client"}] ${m.content}`,
    )
    .join("\n");
}

export interface LlmAssessmentResult {
  report: AssessmentReport;
  removedEvidence: number;
  usage: { inputTokens: number; outputTokens: number };
}

/** Throws if the model output can't be validated; caller decides the fallback. */
export async function llmAssess(
  provider: TextProvider,
  config: ScenarioConfig,
  transcript: TranscriptMessageRef[],
  outcome?: SessionOutcome,
): Promise<LlmAssessmentResult> {
  const result = await provider.complete({
    system: buildAssessorPrompt(config, outcome),
    messages: [{ role: "user", content: `Transcript:\n${formatTranscript(transcript)}` }],
    maxTokens: 4000,
    temperature: 0.2,
    json: true,
    timeoutMs: 90_000,
  });
  const parsed = LlmAssessmentSchema.parse(extractJson(result.text));
  const draft: AssessmentReport = {
    schemaVersion: ASSESSMENT_SCHEMA_VERSION,
    generatedBy: { provider: provider.id, model: provider.model, mock: false },
    generatedAt: new Date().toISOString(),
    evidenceSufficiency: parsed.evidenceSufficiency,
    summary: parsed.summary,
    highlights: parsed.highlights,
    dimensions: parsed.dimensions.map((d) => ({
      ...d,
      label: DIMENSION_LABELS[d.key],
      // Evidence-less indicators are downgraded by verifyEvidence below rather than rejected.
      evidence: d.evidence,
    })),
    reflectiveQuestions: parsed.reflectiveQuestions,
    limitations: [
      ...parsed.limitations,
      "AI-generated educational feedback. It can be wrong; quotations were checked against the transcript.",
    ],
    disclaimer: FEEDBACK_DISCLAIMER,
  };
  // Verify quotes against the stored transcript before schema validation (superRefine needs evidence).
  const verified = verifyEvidence(draft, transcript);
  const report = AssessmentReportSchema.parse(verified.report);
  return { report, removedEvidence: verified.removedEvidence, usage: result.usage };
}
