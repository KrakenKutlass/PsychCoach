import { z } from "zod";
import { ASSESSMENT_DIMENSION_KEYS, INDICATORS } from "./dimensions";

export const ASSESSMENT_SCHEMA_VERSION = "2026-11.1";

export const EvidenceSchema = z.object({
  messageId: z.string().min(1),
  sequenceNumber: z.number().int().min(0),
  /** Must be a verbatim excerpt of the referenced message. */
  quote: z.string().min(1).max(600),
  /** What this excerpt illustrates, e.g. "open question" or "missed opportunity". */
  note: z.string().max(200).optional(),
  kind: z.enum(["strength", "opportunity", "context"]).default("context"),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const DimensionAssessmentSchema = z
  .object({
    key: z.enum(ASSESSMENT_DIMENSION_KEYS),
    label: z.string().min(1),
    relevance: z.enum(["focus", "supporting"]),
    indicator: z.enum(INDICATORS),
    /** Observable behaviour, stated factually. */
    observed: z.array(z.string().min(1)).max(8),
    /** Tentative interpretation of why the observation might matter, kept separate from observation. */
    interpretation: z.string(),
    evidence: z.array(EvidenceSchema).max(6),
    whyItMatters: z.string().min(1),
    strengths: z.array(z.string().min(1)).max(5),
    opportunities: z.array(z.string().min(1)).max(5),
    alternatives: z.array(z.string().min(1)).max(5),
    practiceObjective: z.string().min(1),
  })
  .superRefine((d, ctx) => {
    if (d.indicator !== "insufficient_evidence" && d.evidence.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["evidence"],
        message:
          "A qualitative indicator other than insufficient_evidence must cite transcript evidence",
      });
    }
  });
export type DimensionAssessment = z.infer<typeof DimensionAssessmentSchema>;

export const AssessmentReportSchema = z.object({
  schemaVersion: z.literal(ASSESSMENT_SCHEMA_VERSION),
  generatedBy: z.object({
    provider: z.string().min(1),
    model: z.string().optional(),
    mock: z.boolean(),
  }),
  generatedAt: z.string().datetime(),
  evidenceSufficiency: z.enum(["insufficient", "limited", "adequate"]),
  summary: z.string().min(1),
  highlights: z.array(z.string()).max(5),
  dimensions: z.array(DimensionAssessmentSchema).min(1),
  reflectiveQuestions: z.array(z.string()).max(6),
  limitations: z.array(z.string()).min(1),
  disclaimer: z.string().min(1),
});
export type AssessmentReport = z.infer<typeof AssessmentReportSchema>;

export interface TranscriptMessageRef {
  id: string;
  sequenceNumber: number;
  speaker: "STUDENT" | "CLIENT" | "SYSTEM";
  content: string;
}

const normalise = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

/** True when `quote` appears verbatim (whitespace/quote-style normalised) in `message`. */
export function quoteAppearsIn(quote: string, message: string): boolean {
  const q = normalise(quote)
    .replace(/^\.{3}|\.{3}$/g, "")
    .trim();
  if (q.length === 0) return false;
  return normalise(message).includes(q);
}

export interface EvidenceVerificationResult {
  report: AssessmentReport;
  removedEvidence: number;
  downgradedDimensions: AssessmentDimensionKeyLike[];
}
type AssessmentDimensionKeyLike = DimensionAssessment["key"];

/**
 * Enforces "never fabricate transcript quotations": every evidence item must reference a real
 * message whose content contains the quote. Unverifiable evidence is removed and any dimension
 * left without evidence is downgraded to insufficient_evidence.
 */
export function verifyEvidence(
  report: AssessmentReport,
  transcript: TranscriptMessageRef[],
): EvidenceVerificationResult {
  const byId = new Map(transcript.map((m) => [m.id, m]));
  let removed = 0;
  const downgraded: AssessmentDimensionKeyLike[] = [];
  const dimensions = report.dimensions.map((d) => {
    const evidence = d.evidence.filter((e) => {
      const msg = byId.get(e.messageId);
      const ok =
        !!msg && msg.sequenceNumber === e.sequenceNumber && quoteAppearsIn(e.quote, msg.content);
      if (!ok) removed++;
      return ok;
    });
    if (evidence.length === 0 && d.indicator !== "insufficient_evidence") {
      downgraded.push(d.key);
      return {
        ...d,
        evidence,
        indicator: "insufficient_evidence" as const,
        interpretation:
          "Evidence for this dimension could not be verified against the transcript, so no indicator is given.",
      };
    }
    return { ...d, evidence };
  });
  return {
    report: { ...report, dimensions },
    removedEvidence: removed,
    downgradedDimensions: downgraded,
  };
}

/** Reduced report for plans with basic feedback. */
export function toBasicReport(report: AssessmentReport): AssessmentReport {
  return {
    ...report,
    dimensions: report.dimensions
      .filter((d) => d.relevance === "focus")
      .map((d) => ({
        ...d,
        evidence: d.evidence.slice(0, 1),
        strengths: d.strengths.slice(0, 1),
        opportunities: d.opportunities.slice(0, 1),
        alternatives: [],
        observed: d.observed.slice(0, 2),
      })),
    reflectiveQuestions: report.reflectiveQuestions.slice(0, 1),
  };
}
