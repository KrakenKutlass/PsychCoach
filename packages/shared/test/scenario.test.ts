import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ScenarioConfigSchema,
  filterScenarios,
  listIssueTags,
  splitReply,
  type ScenarioConfig,
} from "../src";

const dir = join(import.meta.dirname, "../../../prisma/seed-data/scenarios");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const raw = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const all: ScenarioConfig[] = files.map((f) => ScenarioConfigSchema.parse(raw(f)));

describe("scenario schema", () => {
  it("ships exactly the five initial fictional adult scenarios", () => {
    expect(all.map((s) => s.slug).sort()).toEqual(
      [
        "anxious-student",
        "complicated-picture",
        "inner-critic",
        "relationship-breakdown",
        "reluctant-client",
      ].sort(),
    );
    expect(all.every((s) => s.clientProfile.age >= 18)).toBe(true);
  });

  it.each(files)("%s validates and has disclosures in every simulation tier", (f) => {
    const s = ScenarioConfigSchema.parse(raw(f));
    const tiers = new Set(s.disclosureMap.map((d) => d.tier));
    expect(tiers.has("initial")).toBe(true);
    expect(tiers.has("rapport")).toBe(true);
    expect(s.safetyNotes.sensitiveContent).toBe(false);
    for (const d of s.assessmentRubric.focusDimensions)
      expect(s.assessmentRubric.dimensionNotes[d]).toBeDefined();
  });

  it("matches the specified ages, difficulties and approaches", () => {
    const by = Object.fromEntries(all.map((s) => [s.slug, s]));
    expect([
      by["anxious-student"]!.clientProfile.age,
      by["anxious-student"]!.difficulty,
      by["anxious-student"]!.approaches,
    ]).toEqual([21, "beginner", ["cbt-informed"]]);
    expect([
      by["relationship-breakdown"]!.clientProfile.age,
      by["relationship-breakdown"]!.difficulty,
    ]).toEqual([34, "beginner"]);
    expect([by["reluctant-client"]!.clientProfile.age, by["reluctant-client"]!.difficulty]).toEqual(
      [46, "intermediate"],
    );
    expect([by["inner-critic"]!.clientProfile.age, by["inner-critic"]!.difficulty]).toEqual([
      29,
      "intermediate",
    ]);
    expect([
      by["complicated-picture"]!.clientProfile.age,
      by["complicated-picture"]!.difficulty,
      by["complicated-picture"]!.assessmentRubric.riskAwarenessRelevant,
    ]).toEqual([52, "advanced", true]);
  });

  it("rejects under-18 clients", () => {
    const s = raw(files[0]!);
    s.clientProfile.age = 16;
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(false);
  });

  it("rejects mismatched age bands", () => {
    const s = raw("anxious-student.json");
    s.clientProfile.ageBand = "55+";
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(false);
  });

  it("rejects duplicate disclosure ids", () => {
    const s = raw(files[0]!);
    s.disclosureMap.push({ ...s.disclosureMap[0] });
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(false);
  });

  it("rejects sensitive scenarios without recorded professional review", () => {
    const s = raw(files[0]!);
    s.safetyNotes.sensitiveContent = true;
    s.safetyNotes.professionalReview = { reviewed: false };
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(false);
    s.safetyNotes.professionalReview = { reviewed: true, reviewer: "Clinical review panel" };
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(true);
  });

  it("rejects unknown approaches and difficulties", () => {
    const s = raw(files[0]!);
    s.approaches = ["hypnotherapy"];
    expect(ScenarioConfigSchema.safeParse(s).success).toBe(false);
  });
});

describe("scenario filtering", () => {
  it("filters by approach", () => {
    expect(filterScenarios(all, { approach: "person-centred" }).map((s) => s.slug)).toEqual([
      "relationship-breakdown",
    ]);
    expect(
      filterScenarios(all, { approach: "cbt-informed" })
        .map((s) => s.slug)
        .sort(),
    ).toEqual(["anxious-student", "inner-critic"]);
  });
  it("filters by difficulty", () => {
    expect(filterScenarios(all, { difficulty: "advanced" }).map((s) => s.slug)).toEqual([
      "complicated-picture",
    ]);
  });
  it("filters by presenting issue (case-insensitive substring of label or tags)", () => {
    expect(filterScenarios(all, { issue: "EXAMS" }).map((s) => s.slug)).toEqual([
      "anxious-student",
    ]);
    expect(filterScenarios(all, { issue: "redundancy" }).map((s) => s.slug)).toEqual([
      "complicated-picture",
    ]);
  });
  it("filters by age band and communication style", () => {
    expect(
      filterScenarios(all, { ageBand: "40-54" })
        .map((s) => s.slug)
        .sort(),
    ).toEqual(["complicated-picture", "reluctant-client"]);
    expect(filterScenarios(all, { communicationStyle: "guarded" }).map((s) => s.slug)).toEqual([
      "reluctant-client",
    ]);
  });
  it("filters by learning objective dimension", () => {
    expect(filterScenarios(all, { objective: "risk_awareness" }).map((s) => s.slug)).toEqual([
      "complicated-picture",
    ]);
  });
  it("combines filters with AND semantics and supports free-text search", () => {
    expect(
      filterScenarios(all, { approach: "integrative", difficulty: "intermediate" }).map(
        (s) => s.slug,
      ),
    ).toEqual(["reluctant-client"]);
    expect(filterScenarios(all, { q: "inner" }).map((s) => s.slug)).toEqual(["inner-critic"]);
    expect(filterScenarios(all, { approach: "solution-focused" })).toEqual([]);
    expect(filterScenarios(all, {})).toHaveLength(5);
  });
  it("lists issue tags for the filter UI", () => {
    expect(listIssueTags(all)).toContain("exams");
  });
});

describe("rupture configuration and cues", () => {
  it("every scenario sets a walk-out tolerance; the beginner introductory scenario never walks out", () => {
    for (const s of all) expect(["off", "high", "medium", "low"]).toContain(s.rupture.tolerance);
    expect(all.find((s) => s.slug === "anxious-student")!.rupture.tolerance).toBe("off");
  });
  it("scenarios without rupture content default to walk-out off", () => {
    const s = raw(files[0]!);
    delete s.rupture;
    delete s.nonverbalCues;
    const parsed = ScenarioConfigSchema.parse(s);
    expect(parsed.rupture.tolerance).toBe("off");
    expect(parsed.nonverbalCues.irritated.length).toBeGreaterThan(0);
  });
  it("splits replies into non-verbal cues and speech", () => {
    expect(splitReply("[folds arms] I don't see the point. [looks away]")).toEqual([
      { kind: "cue", text: "folds arms" },
      { kind: "speech", text: "I don't see the point." },
      { kind: "cue", text: "looks away" },
    ]);
    expect(splitReply("No cues here.")).toEqual([{ kind: "speech", text: "No cues here." }]);
  });
});
