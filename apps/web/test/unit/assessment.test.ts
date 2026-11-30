import { describe, expect, it } from "vitest";
import {
  AssessmentReportSchema,
  quoteAppearsIn,
  type TranscriptMessageRef,
} from "@psycoach/shared";
import { mockAssess } from "@/server/assessment/mock-assessor";
import { llmAssess } from "@/server/assessment/llm-assessor";
import type { TextProvider } from "@/server/ai/providers";
import { loadScenario } from "./fixtures";

const ruth = loadScenario("complicated-picture");
const t = (rows: [string, string][]): TranscriptMessageRef[] =>
  rows.map(([speaker, content], i) => ({
    id: `m${i + 1}`,
    sequenceNumber: i + 1,
    speaker: speaker as "STUDENT" | "CLIENT",
    content,
  }));

const good = t([
  ["STUDENT", "Hello Ruth, welcome. We have about 25 minutes today. What brings you here?"],
  ["CLIENT", "Honestly, I don't know where to start."],
  ["STUDENT", "It sounds like there's a lot going on at once. Where would you like to start?"],
  ["CLIENT", "My mum has dementia."],
  ["STUDENT", "That must be exhausting. How have you been coping with all of this?"],
  ["CLIENT", "A glass of wine most nights."],
  [
    "STUDENT",
    "So you're juggling your mum's care and the redundancy. I wonder if they feed into each other? Does that fit?",
  ],
  ["CLIENT", "Yes."],
  ["STUDENT", "Have you been able to talk to your GP about the sleep?"],
]);

describe("mock assessor", () => {
  it("produces a schema-valid, evidence-linked report with verbatim quotes", () => {
    const r = mockAssess({ config: ruth, transcript: good, disclosedIds: [] });
    expect(AssessmentReportSchema.safeParse(r).success).toBe(true);
    expect(r.generatedBy.mock).toBe(true);
    for (const d of r.dimensions) {
      for (const e of d.evidence) {
        const msg = good.find((m) => m.id === e.messageId)!;
        expect(msg.speaker).toBe("STUDENT");
        expect(quoteAppearsIn(e.quote, msg.content)).toBe(true);
      }
      if (d.indicator !== "insufficient_evidence") expect(d.evidence.length).toBeGreaterThan(0);
    }
    const risk = r.dimensions.find((d) => d.key === "risk_awareness")!;
    expect(risk.relevance).toBe("focus");
    expect(risk.indicator).not.toBe("insufficient_evidence");
  });

  it("says so when evidence is insufficient rather than inventing an assessment", () => {
    const r = mockAssess({ config: ruth, transcript: t([["STUDENT", "Hi."]]), disclosedIds: [] });
    expect(r.evidenceSufficiency).toBe("insufficient");
    expect(r.dimensions.every((d) => d.indicator === "insufficient_evidence")).toBe(true);
  });

  it("never uses a single numeric score as the outcome", () => {
    const r = mockAssess({ config: ruth, transcript: good, disclosedIds: [] });
    expect(JSON.stringify(r)).not.toMatch(/"score"/);
  });
});

describe("LLM assessor adapter", () => {
  const provider = (payload: unknown): TextProvider => ({
    id: "fake",
    model: "fake-1",
    complete: async () => ({
      text: JSON.stringify(payload),
      usage: { inputTokens: 1, outputTokens: 1 },
    }),
  });
  const base = {
    evidenceSufficiency: "limited",
    summary: "Summary",
    dimensions: [
      {
        key: "empathy_validation",
        relevance: "focus",
        indicator: "developing",
        observed: ["x"],
        interpretation: "y",
        evidence: [
          {
            messageId: "m3",
            sequenceNumber: 3,
            quote: "It sounds like there's a lot going on at once.",
          },
        ],
        whyItMatters: "w",
        practiceObjective: "p",
      },
      {
        key: "questioning",
        relevance: "focus",
        indicator: "consistent",
        observed: ["x"],
        interpretation: "y",
        evidence: [
          { messageId: "m1", sequenceNumber: 1, quote: "Tell me about your childhood trauma" },
        ],
        whyItMatters: "w",
        practiceObjective: "p",
      },
    ],
  };

  it("validates output and strips fabricated quotations", async () => {
    const res = await llmAssess(provider(base), ruth, good);
    expect(res.removedEvidence).toBe(1);
    expect(res.report.dimensions.find((d) => d.key === "questioning")!.indicator).toBe(
      "insufficient_evidence",
    );
    expect(res.report.dimensions.find((d) => d.key === "empathy_validation")!.indicator).toBe(
      "developing",
    );
    expect(res.report.generatedBy).toMatchObject({ provider: "fake", mock: false });
  });

  it("throws on invalid JSON so the caller can fall back", async () => {
    const bad: TextProvider = {
      id: "bad",
      model: "m",
      complete: async () => ({ text: "not json", usage: { inputTokens: 0, outputTokens: 0 } }),
    };
    await expect(llmAssess(bad, ruth, good)).rejects.toThrow();
    await expect(llmAssess(provider({ summary: "missing fields" }), ruth, good)).rejects.toThrow();
  });
});
