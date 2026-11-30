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

export interface ProviderOptions {
  /** Base URL of the API, e.g. https://api.openai.com/v1 or http://192.168.1.50:11434/v1. */
  baseUrl?: string;
  /** Overrides each request's timeout (local models on modest hardware can be slow). */
  timeoutMs?: number;
  /** Send `response_format: json_object`. Disable for servers that reject it. Default true. */
  jsonMode?: boolean;
  /**
   * Extra fields merged into the request body, e.g. vLLM/Qwen3
   * `{"chat_template_kwargs":{"enable_thinking":false}}`. Cannot override model/messages.
   */
  extraBody?: Record<string, unknown>;
  /** Identifier recorded on sessions and shown in the UI. */
  id?: string;
}

const RESERVED_BODY_KEYS = new Set(["model", "messages", "stream"]);
function omitReserved(extra?: Record<string, unknown>) {
  if (!extra) return {};
  return Object.fromEntries(Object.entries(extra).filter(([k]) => !RESERVED_BODY_KEYS.has(k)));
}

/**
 * Removes `<think>…</think>` reasoning blocks some models emit before the answer. An unclosed
 * block (reasoning cut off by the token limit) means there is no answer, so it yields "".
 */
export function stripReasoning(text: string): string {
  let out = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const open = out.search(/<think>/i);
  if (open !== -1) out = out.slice(0, open);
  return out.trim();
}

/**
 * Ensures an OpenAI-style base URL ends in /v1 when no path was given
 * (e.g. "http://host:11434" -> "http://host:11434/v1"); otherwise uses it as provided.
 */
export function normaliseBaseUrl(raw: string, fallbackPath = "/v1"): string {
  const url = new URL(raw);
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${path === "" ? fallbackPath : path}`;
}

/**
 * OpenAI Chat Completions adapter. Also used for any OpenAI-compatible server
 * (Ollama, LM Studio, vLLM, llama.cpp server, LocalAI...) via `baseUrl`; the API key is optional.
 */
export function createOpenAIProvider(
  apiKey: string | undefined,
  model = "gpt-4.1-mini",
  fetchImpl: FetchLike = fetch,
  opts: ProviderOptions = {},
): TextProvider {
  const id = opts.id ?? "openai";
  const endpoint = `${normaliseBaseUrl(opts.baseUrl ?? "https://api.openai.com/v1")}/chat/completions`;
  const jsonMode = opts.jsonMode ?? true;
  return {
    id,
    model,
    async complete(req) {
      const data = await postJson(
        fetchImpl,
        endpoint,
        apiKey ? { authorization: `Bearer ${apiKey}` } : {},
        {
          model,
          max_tokens: req.maxTokens,
          temperature: req.temperature ?? 0.7,
          stream: false,
          messages: [
            {
              role: "system",
              content:
                req.json && !jsonMode
                  ? `${req.system}\n\nRespond with a single JSON object only.`
                  : req.system,
            },
            ...req.messages,
          ],
          ...(req.json && jsonMode ? { response_format: { type: "json_object" } } : {}),
          ...omitReserved(opts.extraBody),
        },
        opts.timeoutMs ?? req.timeoutMs ?? 30_000,
        id,
      );
      const choices = data.choices as { message?: { content?: string } }[] | undefined;
      const usage = data.usage as
        { prompt_tokens?: number; completion_tokens?: number } | undefined;
      return {
        // Reasoning models (Qwen3, DeepSeek-R1...) may inline their thinking; never show it.
        text: stripReasoning(choices?.[0]?.message?.content ?? ""),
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
  opts: ProviderOptions = {},
): TextProvider {
  const endpoint = `${normaliseBaseUrl(opts.baseUrl ?? "https://api.anthropic.com/v1")}/messages`;
  return {
    id: "anthropic",
    model,
    async complete(req) {
      const data = await postJson(
        fetchImpl,
        endpoint,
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
        opts.timeoutMs ?? req.timeoutMs ?? 30_000,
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

/** Provider names accepted for self-hosted OpenAI-compatible servers. */
export const OPENAI_COMPATIBLE_ALIASES = [
  "openai-compatible",
  "local",
  "ollama",
  "lmstudio",
  "vllm",
  "llamacpp",
  "localai",
] as const;

export interface ProviderConfig {
  provider?: string;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  jsonMode?: boolean;
  extraBody?: Record<string, unknown>;
}

/**
 * Why a configured provider can't be used, as a short operator-facing hint (env var names only,
 * never values). Null when the config is usable or no provider is set.
 */
export function providerConfigIssue(cfg: ProviderConfig, prefix = "AI_TEXT"): string | null {
  const id = cfg.provider?.toLowerCase();
  if (!id || id === "mock" || id === "none") return null;
  if ((OPENAI_COMPATIBLE_ALIASES as readonly string[]).includes(id)) {
    const missing = [!cfg.baseUrl && `${prefix}_BASE_URL`, !cfg.model && `${prefix}_MODEL`].filter(
      Boolean,
    );
    return missing.length ? `${prefix}_PROVIDER=${id} needs ${missing.join(" and ")}` : null;
  }
  if (id !== "openai" && id !== "anthropic")
    return `Unknown ${prefix}_PROVIDER "${id}" (use openai, anthropic or openai-compatible)`;
  if (!cfg.apiKey) return `${prefix}_PROVIDER=${id} needs ${prefix}_API_KEY`;
  return null;
}

export function createProvider(
  cfg: ProviderConfig,
  fetchImpl: FetchLike = fetch,
): TextProvider | null {
  const id = cfg.provider?.toLowerCase();
  if (!id || id === "mock" || id === "none") return null;

  if ((OPENAI_COMPATIBLE_ALIASES as readonly string[]).includes(id)) {
    if (!cfg.baseUrl || !cfg.model) {
      logger.warn("ai.provider_misconfigured", {
        provider: id,
        missing: [!cfg.baseUrl && "BASE_URL", !cfg.model && "MODEL"].filter(Boolean),
      });
      return null;
    }
    return createOpenAIProvider(cfg.apiKey, cfg.model, fetchImpl, {
      id: "openai-compatible",
      baseUrl: cfg.baseUrl,
      // Local models are often slower than hosted APIs.
      timeoutMs: cfg.timeoutMs ?? 120_000,
      jsonMode: cfg.jsonMode,
      extraBody: cfg.extraBody,
    });
  }

  if (!cfg.apiKey) {
    logger.warn("ai.provider_missing_key", { provider: id });
    return null;
  }
  const opts = {
    baseUrl: cfg.baseUrl,
    timeoutMs: cfg.timeoutMs,
    jsonMode: cfg.jsonMode,
    extraBody: cfg.extraBody,
  };
  if (id === "openai") return createOpenAIProvider(cfg.apiKey, cfg.model, fetchImpl, opts);
  if (id === "anthropic") return createAnthropicProvider(cfg.apiKey, cfg.model, fetchImpl, opts);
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
