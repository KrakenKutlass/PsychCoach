import "server-only";
import { env } from "../env";
import { createProvider, type TextProvider } from "./providers";

export function getSimulatorProvider(): TextProvider | null {
  const e = env();
  return createProvider(e.AI_TEXT_PROVIDER, e.AI_TEXT_API_KEY, e.AI_TEXT_MODEL);
}

export function getAssessorProvider(): TextProvider | null {
  const e = env();
  const provider = e.AI_ASSESSMENT_PROVIDER ?? e.AI_TEXT_PROVIDER;
  const key = e.AI_ASSESSMENT_API_KEY ?? e.AI_TEXT_API_KEY;
  return createProvider(provider, key, e.AI_ASSESSMENT_MODEL ?? e.AI_TEXT_MODEL);
}

export function simulatorInfo() {
  const p = getSimulatorProvider();
  return p
    ? { provider: p.id, mock: false, label: `AI simulated client (${p.id})` }
    : {
        provider: "mock",
        mock: true,
        label: "Offline demo simulator (rule-based, no AI provider configured)",
      };
}

export function assessorInfo() {
  const p = getAssessorProvider();
  return p ? { provider: p.id, mock: false } : { provider: "mock", mock: true };
}
