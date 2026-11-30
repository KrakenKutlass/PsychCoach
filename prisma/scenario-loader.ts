import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ScenarioConfigSchema, type ScenarioConfig } from "@psycoach/shared";

export const SCENARIO_DATA_DIR = join(import.meta.dirname, "seed-data", "scenarios");

export interface LoadedScenario {
  file: string;
  config: ScenarioConfig;
  contentHash: string;
}

/** Stable JSON stringify (sorted keys) so the content hash only changes when content changes. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Loads and validates every scenario JSON file. Throws with file context on invalid data. */
export function loadScenarioFiles(dir = SCENARIO_DATA_DIR): LoadedScenario[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => {
      const raw = JSON.parse(readFileSync(join(dir, file), "utf8"));
      const parsed = ScenarioConfigSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(`Invalid scenario ${file}: ${parsed.error.message}`);
      }
      const contentHash = createHash("sha256").update(stableStringify(parsed.data)).digest("hex");
      return { file, config: parsed.data, contentHash };
    });
}
