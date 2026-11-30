import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_SCHEMA_VERSION,
  AssessmentReportSchema,
  DimensionAssessmentSchema,
  quoteAppearsIn,
  toBasicReport,
  verifyEvidence,
  type AssessmentReport,
  type TranscriptMessageRef,
} from "../src";

const transcript: TranscriptMessageRef[] = [
  {
    id: "m1",
    sequenceNumber: 1,
    speaker: "STUDENT",
    content: "Hi Leah. What brings you here today?",
  },
  { id: "m2", sequenceNumber: 2, speaker: "CLIENT", content: "It's just exams, really." },
  {
    id: "m3",
    sequenceNumber: 3,
    speaker: "STUDENT",
    content: "It sounds like  the exams have been weighing on you.",
  },
];

const dim = (over: Partial<Record<string, unknown>> = {}) => ({
  key: "questioning",
  label: "Open and closed questioning",
  relevance: "focus",
  indicator: "emerging",
  observed: ["One open question"],
  interpretation: "Tentative.",
  evidence: [
    { messageId: "m1", sequenceNumber: 1, quote: "What brings you here today?", kind: "strength" },
  ],
  whyItMatters: "Why",
  strengths: ["s"],
  opportunities: [],
  alternatives: [],
  practiceObjective: "p",
  ...over,
});

const report = (dims: unknown[]): AssessmentReport =>
  AssessmentReportSchema.parse({
    schemaVersion: ASSESSMENT_SCHEMA_VERSION,
    generatedBy: { provider: "test", mock: true },
    generatedAt: new Date().toISOString(),
    evidenceSufficiency: "limited",
    summary: "Summary",
    highlights: [],
    dimensions: dims,
    reflectiveQuestions: ["q1", "q2"],
    limitations: ["l"],
    disclaimer: "d",
  });

describe("assessment JSON validation", () => {
  it("accepts a well-formed report", () => {
    expect(() => report([dim()])).not.toThrow();
  });
  it("requires evidence for any indicator other than insufficient_evidence", () => {
    expect(DimensionAssessmentSchema.safeParse(dim({ evidence: [] })).success).toBe(false);
    expect(
      DimensionAssessmentSchema.safeParse(dim({ evidence: [], indicator: "insufficient_evidence" }))
        .success,
    ).toBe(true);
  });
  it("rejects numeric scores and unknown indicators", () => {
    expect(DimensionAssessmentSchema.safeParse(dim({ indicator: 7 })).success).toBe(false);
    expect(DimensionAssessmentSchema.safeParse(dim({ indicator: "excellent" })).success).toBe(
      false,
    );
  });
  it("rejects reports with the wrong schema version", () => {
    expect(
      AssessmentReportSchema.safeParse({ ...report([dim()]), schemaVersion: "1999" }).success,
    ).toBe(false);
  });
});

describe("assessment evidence references", () => {
  it("matches quotes verbatim, tolerating whitespace and quote-style differences", () => {
    expect(quoteAppearsIn("the exams have been weighing", transcript[2]!.content)).toBe(true);
    expect(quoteAppearsIn("It’s just exams", transcript[1]!.content)).toBe(true);
    expect(quoteAppearsIn("You failed your exams", transcript[1]!.content)).toBe(false);
  });

  it("removes fabricated quotes and downgrades dimensions left without evidence", () => {
    const r = report([
      dim(),
      dim({
        key: "empathy_validation",
        evidence: [
          {
            messageId: "m3",
            sequenceNumber: 3,
            quote: "I totally understand your pain",
            kind: "strength",
          },
        ],
      }),
    ]);
    const {
      report: verified,
      removedEvidence,
      downgradedDimensions,
    } = verifyEvidence(r, transcript);
    expect(removedEvidence).toBe(1);
    expect(downgradedDimensions).toEqual(["empathy_validation"]);
    expect(verified.dimensions[1]!.indicator).toBe("insufficient_evidence");
    expect(verified.dimensions[0]!.evidence).toHaveLength(1);
    expect(AssessmentReportSchema.safeParse(verified).success).toBe(true);
  });

  it("rejects evidence pointing at the wrong message or sequence number", () => {
    const r = report([
      dim({
        evidence: [{ messageId: "m2", sequenceNumber: 2, quote: "What brings you here today?" }],
      }),
    ]);
    expect(verifyEvidence(r, transcript).report.dimensions[0]!.indicator).toBe(
      "insufficient_evidence",
    );
    const r2 = report([
      dim({
        evidence: [{ messageId: "m1", sequenceNumber: 9, quote: "What brings you here today?" }],
      }),
    ]);
    expect(verifyEvidence(r2, transcript).removedEvidence).toBe(1);
    const r3 = report([
      dim({
        evidence: [{ messageId: "nope", sequenceNumber: 1, quote: "What brings you here today?" }],
      }),
    ]);
    expect(verifyEvidence(r3, transcript).removedEvidence).toBe(1);
  });

  it("basic reports keep only focus dimensions and trim detail", () => {
    const basic = toBasicReport(
      report([dim(), dim({ key: "active_listening", relevance: "supporting" })]),
    );
    expect(basic.dimensions.map((d) => d.key)).toEqual(["questioning"]);
    expect(basic.reflectiveQuestions).toHaveLength(1);
    expect(basic.dimensions[0]!.alternatives).toEqual([]);
  });
});
