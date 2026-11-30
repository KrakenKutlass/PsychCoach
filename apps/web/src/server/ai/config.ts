import "server-only";
import { env } from "../env";
import {
  createProvider,
  providerConfigIssue,
  type ProviderConfig,
  type TextProvider,
} from "./providers";

function simulatorConfig(): ProviderConfig {
  const e = env();
  return {
    provider: e.AI_TEXT_PROVIDER,
    apiKey: e.AI_TEXT_API_KEY,
    model: e.AI_TEXT_MODEL,
    baseUrl: e.AI_TEXT_BASE_URL,
    timeoutMs: e.AI_TEXT_TIMEOUT_MS,
    jsonMode: e.AI_TEXT_JSON_MODE,
    extraBody: e.AI_TEXT_EXTRA_BODY,
  };
}

export function getSimulatorProvider(): TextProvider | null {
  return createProvider(simulatorConfig());
}

/**
 * Feedback uses the text provider unless AI_ASSESSMENT_PROVIDER is set. Individual
 * AI_ASSESSMENT_* values override the text ones; the text key and base URL are only reused when
 * both point at the same provider, so a hosted key is never sent to a local server or vice versa.
 */
function assessorConfig(): ProviderConfig {
  const e = env();
  const provider = e.AI_ASSESSMENT_PROVIDER ?? e.AI_TEXT_PROVIDER;
  const sameProvider = !e.AI_ASSESSMENT_PROVIDER || e.AI_ASSESSMENT_PROVIDER === e.AI_TEXT_PROVIDER;
  return {
    provider,
    apiKey: e.AI_ASSESSMENT_API_KEY ?? (sameProvider ? e.AI_TEXT_API_KEY : undefined),
    model: e.AI_ASSESSMENT_MODEL ?? (sameProvider ? e.AI_TEXT_MODEL : undefined),
    baseUrl: e.AI_ASSESSMENT_BASE_URL ?? (sameProvider ? e.AI_TEXT_BASE_URL : undefined),
    timeoutMs: e.AI_ASSESSMENT_TIMEOUT_MS ?? (sameProvider ? e.AI_TEXT_TIMEOUT_MS : undefined),
    jsonMode: e.AI_ASSESSMENT_JSON_MODE ?? (sameProvider ? e.AI_TEXT_JSON_MODE : undefined),
    extraBody: e.AI_ASSESSMENT_EXTRA_BODY ?? (sameProvider ? e.AI_TEXT_EXTRA_BODY : undefined),
  };
}

export function getAssessorProvider(): TextProvider | null {
  return createProvider(assessorConfig());
}

/** Operator hints for /api/health when a provider is set but unusable. */
export function providerIssues() {
  const prefix = env().AI_ASSESSMENT_PROVIDER ? "AI_ASSESSMENT" : "AI_TEXT";
  return {
    text: providerConfigIssue(simulatorConfig()),
    assessment: providerConfigIssue(assessorConfig(), prefix),
  };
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
