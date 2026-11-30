import { logger } from "../logger";

/**
 * Text-model provider adapter. Vendors can be swapped by configuration without touching the
 * simulator or assessor. When no provider is configured, callers fall back to the clearly
 * labelled offline mock implementations.
 */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature?: number;
  /** Ask the provider for a JSON object response where supported. */
  json?: boolean;
  timeoutMs?: number;
}

export interface CompletionResult {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

export interface TextProvider {
  id: string;
  model: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export class ProviderError extends Error {
  constructor(
    public provider: string,
    public status: number | null,
    message: string,
  ) {
    super(message);
  }
}

type FetchLike = typeof fetch;

async function postJson(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  provider: string,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Do not log provider response bodies: they can echo prompt content.
      throw new ProviderError(
        provider,
        res.status,
        `${provider} request failed with status ${res.status}`,
      );
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError(
      provider,
      null,
      err instanceof Error && err.name === "AbortError"
        ? `${provider} request timed out`
        : `${provider} request failed`,
    );
  } finally {
    clearTimeout(timer);
  }
}

export function createOpenAIProvider(
  apiKey: string,
  model = "gpt-4.1-mini",
  fetchImpl: FetchLike = fetch,
): TextProvider {
  return {
    id: "openai",
    model,
    async complete(req) {
      const data = await postJson(
        fetchImpl,
        "https://api.openai.com/v1/chat/completions",
        { authorization: `Bearer ${apiKey}` },
        {
          model,
          max_tokens: req.maxTokens,
          temperature: req.temperature ?? 0.7,
          messages: [{ role: "system", content: req.system }, ...req.messages],
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        },
        req.timeoutMs ?? 30_000,
        "openai",
      );
      const choices = data.choices as { message?: { content?: string } }[] | undefined;
      const usage = data.usage as
        { prompt_tokens?: number; completion_tokens?: number } | undefined;
      return {
        text: choices?.[0]?.message?.content ?? "",
        usage: {
          inputTokens: usage?.prompt_tokens ?? 0,
          outputTokens: usage?.completion_tokens ?? 0,
        },
      };
    },
  };
}

export function createAnthropicProvider(
  apiKey: string,
  model = "claude-sonnet-5-5",
  fetchImpl: FetchLike = fetch,
): TextProvider {
  return {
    id: "anthropic",
    model,
    async complete(req) {
      const data = await postJson(
        fetchImpl,
        "https://api.anthropic.com/v1/messages",
        { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        {
          model,
          max_tokens: req.maxTokens,
          temperature: req.temperature ?? 0.7,
          system: req.json
            ? `${req.system}\n\nRespond with a single JSON object only.`
            : req.system,
          messages: req.messages,
        },
        req.timeoutMs ?? 30_000,
        "anthropic",
      );
      const content = data.content as { type: string; text?: string }[] | undefined;
      const usage = data.usage as { input_tokens?: number; output_tokens?: number } | undefined;
      return {
        text:
          content
            ?.filter((c) => c.type === "text")
            .map((c) => c.text ?? "")
            .join("") ?? "",
        usage: { inputTokens: usage?.input_tokens ?? 0, outputTokens: usage?.output_tokens ?? 0 },
      };
    },
  };
}

export function createProvider(
  provider: string | undefined,
  apiKey: string | undefined,
  model: string | undefined,
): TextProvider | null {
  const id = provider?.toLowerCase();
  if (!id || id === "mock" || id === "none") return null;
  if (!apiKey) {
    logger.warn("ai.provider_missing_key", { provider: id });
    return null;
  }
  if (id === "openai") return createOpenAIProvider(apiKey, model);
  if (id === "anthropic") return createAnthropicProvider(apiKey, model);
  logger.warn("ai.provider_unknown", { provider: id });
  return null;
}

/** Extracts a JSON object from a model response (tolerates code fences / surrounding text). */
export function extractJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}
