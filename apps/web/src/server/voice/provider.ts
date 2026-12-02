import type { ScenarioConfig } from "@psycoach/shared";
import { env } from "../env";
import { ProviderError } from "../ai/providers";
import { buildSimulatorPrompt } from "../simulation/prompt";
import { analyseUtterance } from "../simulation/analysis";
import type { SimulationState } from "../simulation/state";

/**
 * Voice provider adapter. Issues SHORT-LIVED client credentials only; the permanent provider key
 * never leaves the server. Raw audio is streamed directly between the client and the provider and
 * is never stored by PsychCoach; only text transcripts are persisted.
 */
export interface VoiceCredential {
  provider: string;
  model: string;
  clientSecret: string;
  expiresAt: string;
  /** Endpoint the client uses to establish the realtime connection (WebRTC SDP exchange). */
  connectUrl: string;
}

export interface VoiceProvider {
  id: string;
  createEphemeralSession(params: {
    config: ScenarioConfig;
    state: SimulationState;
    maxSeconds: number;
  }): Promise<VoiceCredential>;
}

export const VOICE_DISCLOSURE =
  "Voice practice streams your microphone audio to a third-party AI provider (OpenAI) for real-time processing. " +
  "PsychCoach does not record or store audio; only the text transcript is saved to your session history.";

export function createOpenAIRealtimeProvider(
  apiKey: string,
  model: string,
  voice: string,
  fetchImpl: typeof fetch = fetch,
): VoiceProvider {
  return {
    id: "openai-realtime",
    async createEphemeralSession({ config, state, maxSeconds }) {
      const instructions = buildSimulatorPrompt({
        config,
        state,
        analysis: analyseUtterance(""),
        studentText: "",
      }).replace(/## Output format[\s\S]*$/, "Speak naturally as the client. Do not output JSON.");
      const res = await fetchImpl("https://api.openai.com/v1/realtime/client_secrets", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          expires_after: { anchor: "created_at", seconds: Math.min(600, Math.max(60, maxSeconds)) },
          session: {
            type: "realtime",
            model,
            instructions,
            audio: {
              input: {
                transcription: { model: "gpt-4o-mini-transcribe" },
                turn_detection: { type: "server_vad" },
              },
              output: { voice },
            },
          },
        }),
      });
      if (!res.ok)
        throw new ProviderError(
          "openai-realtime",
          res.status,
          `Realtime session request failed (${res.status})`,
        );
      const data = (await res.json()) as { value?: string; expires_at?: number };
      if (!data.value)
        throw new ProviderError(
          "openai-realtime",
          null,
          "Realtime session response missing client secret",
        );
      return {
        provider: "openai-realtime",
        model,
        clientSecret: data.value,
        expiresAt: new Date(
          (data.expires_at ?? Math.floor(Date.now() / 1000) + 60) * 1000,
        ).toISOString(),
        connectUrl: "https://api.openai.com/v1/realtime/calls",
      };
    },
  };
}

export function getVoiceProvider(): VoiceProvider | null {
  const e = env();
  const id = e.AI_VOICE_PROVIDER?.toLowerCase();
  if (!id || !e.AI_VOICE_API_KEY) return null;
  if (id === "openai" || id === "openai-realtime") {
    return createOpenAIRealtimeProvider(
      e.AI_VOICE_API_KEY,
      e.AI_VOICE_MODEL ?? "gpt-realtime",
      e.AI_VOICE_NAME ?? "marin",
    );
  }
  return null;
}
