import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ScenarioConfigSchema, type ScenarioConfig } from "@psycoach/shared";

export function loadScenario(slug: string): ScenarioConfig {
  const file = join(import.meta.dirname, "../../../../prisma/seed-data/scenarios", `${slug}.json`);
  return ScenarioConfigSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}
