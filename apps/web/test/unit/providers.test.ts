import { describe, expect, it, vi } from "vitest";
import {
  stripReasoning,
  createAnthropicProvider,
  createOpenAIProvider,
  createProvider,
  extractJson,
  ProviderError,
} from "@/server/ai/providers";
import { createOpenAIRealtimeProvider } from "@/server/voice/provider";
import { checkRateLimit, resetRateLimits } from "@/server/rate-limit";
import { initialState } from "@/server/simulation/state";
import { loadScenario } from "./fixtures";

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("text provider adapters (mocked HTTP, no paid calls)", () => {
  it("OpenAI adapter sends the key server-side and parses the reply", async () => {
    const f = vi.fn().mockResolvedValue(
      ok({
        choices: [{ message: { content: "hello" } }],
        usage: { prompt_tokens: 3, completion_tokens: 2 },
      }),
    );
    const p = createOpenAIProvider("sk-test", "gpt-test", f);
    const r = await p.complete({
      system: "sys",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 10,
      json: true,
    });
    expect(r).toEqual({ text: "hello", usage: { inputTokens: 3, outputTokens: 2 } });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer sk-test");
    expect(JSON.parse(init.body).response_format).toEqual({ type: "json_object" });
  });

  it("Anthropic adapter uses the Messages API shape", async () => {
    const f = vi.fn().mockResolvedValue(
      ok({
        content: [{ type: "text", text: "hi there" }],
        usage: { input_tokens: 4, output_tokens: 1 },
      }),
    );
    const p = createAnthropicProvider("ak-test", "claude-sonnet-5-5", f);
    const r = await p.complete({
      system: "sys",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 10,
    });
    expect(r.text).toBe("hi there");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers["x-api-key"]).toBe("ak-test");
    expect(JSON.parse(init.body)).toMatchObject({ model: "claude-sonnet-5-5", system: "sys" });
  });

  it("maps HTTP failures to ProviderError without leaking response bodies", async () => {
    const f = vi.fn().mockResolvedValue(new Response("secret prompt echo", { status: 500 }));
    const err = await createOpenAIProvider("k", "m", f)
      .complete({ system: "s", messages: [], maxTokens: 1 })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(String(err.message)).not.toContain("secret");
  });

  it("falls back to mock (null) when unconfigured or missing a key", () => {
    expect(createProvider({ apiKey: "k" })).toBeNull();
    expect(createProvider({ provider: "mock", apiKey: "k" })).toBeNull();
    expect(createProvider({ provider: "openai" })).toBeNull();
    expect(createProvider({ provider: "openai", apiKey: "k" })?.id).toBe("openai");
  });

  it("supports OpenAI-compatible servers on the local network without an API key", async () => {
    const f = vi.fn().mockResolvedValue(ok({ choices: [{ message: { content: "{}" } }] }));
    const p = createProvider(
      { provider: "ollama", baseUrl: "http://192.168.1.50:11434", model: "llama3.1:8b" },
      f,
    );
    expect(p?.id).toBe("openai-compatible");
    await p!.complete({
      system: "s",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 5,
      json: true,
    });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://192.168.1.50:11434/v1/chat/completions");
    expect(init.headers.authorization).toBeUndefined();
    expect(JSON.parse(init.body)).toMatchObject({
      model: "llama3.1:8b",
      stream: false,
      response_format: { type: "json_object" },
    });
  });

  it("keeps an explicit base path, sends an optional key, and can disable JSON mode", async () => {
    const f = vi.fn().mockResolvedValue(ok({ choices: [{ message: { content: "{}" } }] }));
    const p = createProvider(
      {
        provider: "openai-compatible",
        baseUrl: "http://10.0.0.5:8000/custom/v1/",
        model: "m",
        apiKey: "local-key",
        jsonMode: false,
      },
      f,
    );
    await p!.complete({ system: "sys", messages: [], maxTokens: 5, json: true });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("http://10.0.0.5:8000/custom/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer local-key");
    const body = JSON.parse(init.body);
    expect(body.response_format).toBeUndefined();
    expect(body.messages[0].content).toContain("Respond with a single JSON object only.");
  });

  it("refuses an OpenAI-compatible provider without a base URL or model (falls back to demo)", () => {
    expect(createProvider({ provider: "local", model: "m" })).toBeNull();
    expect(createProvider({ provider: "local", baseUrl: "http://10.0.0.5:8000/v1" })).toBeNull();
  });

  it("uses the configured timeout for slow local models", async () => {
    const f = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
          );
        }),
    );
    const p = createProvider(
      { provider: "vllm", baseUrl: "http://10.0.0.5:8000/v1", model: "m", timeoutMs: 1000 },
      f as unknown as typeof fetch,
    );
    const err = await p!
      .complete({ system: "s", messages: [], maxTokens: 1, timeoutMs: 60_000 })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.message).toMatch(/timed out/);
  });

  it("strips reasoning blocks from thinking models and merges extra body fields", async () => {
    const f = vi
      .fn()
      .mockResolvedValue(
        ok({
          choices: [
            {
              message: {
                content:
                  '<think>Let me consider {braces}...</think>\n{"reply":"Hi","disclosedIds":[]}',
              },
            },
          ],
        }),
      );
    const p = createProvider(
      {
        provider: "vllm",
        baseUrl: "http://utvllm.example:8000",
        model: "radiance/qwen-test",
        apiKey: "k",
        extraBody: {
          chat_template_kwargs: { enable_thinking: false },
          model: "hijack",
          messages: [],
        },
      },
      f,
    );
    const r = await p!.complete({
      system: "s",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 5,
      json: true,
    });
    expect(r.text).toBe('{"reply":"Hi","disclosedIds":[]}');
    const body = JSON.parse(f.mock.calls[0]![1].body);
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(body.model).toBe("radiance/qwen-test"); // reserved keys can't be overridden
    expect(body.messages.length).toBe(2);
  });

  it("treats an unfinished reasoning block as no answer", () => {
    expect(stripReasoning("<think>still thinking when the token limit hit")).toBe("");
    expect(stripReasoning("Answer")).toBe("Answer");
    expect(stripReasoning("<THINK>a</THINK> Answer <think>b</think>")).toBe("Answer");
  });

  it("extracts JSON from fenced or chatty model output", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":2} hope that helps')).toEqual({ a: 2 });
    expect(extractJson("nope")).toBeNull();
  });
});

describe("voice provider adapter", () => {
  it("requests a short-lived client secret and never returns the permanent key", async () => {
    const f = vi.fn().mockResolvedValue(ok({ value: "ek_ephemeral", expires_at: 1_900_000_000 }));
    const p = createOpenAIRealtimeProvider("sk-permanent", "gpt-realtime", "marin", f);
    const cfg = loadScenario("anxious-student");
    const cred = await p.createEphemeralSession({
      config: cfg,
      state: initialState(cfg),
      maxSeconds: 5000,
    });
    expect(cred.clientSecret).toBe("ek_ephemeral");
    expect(JSON.stringify(cred)).not.toContain("sk-permanent");
    const body = JSON.parse(f.mock.calls[0]![1].body);
    expect(body.expires_after.seconds).toBeLessThanOrEqual(600);
    expect(body.session.instructions).not.toContain('"disclosedIds"');
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within the window", () => {
    resetRateLimits();
    for (let i = 0; i < 10; i++) checkRateLimit("sessionCreate", "u1", 1000);
    expect(() => checkRateLimit("sessionCreate", "u1", 1000)).toThrow(/Too many requests/);
    expect(() => checkRateLimit("sessionCreate", "u2", 1000)).not.toThrow();
    expect(() => checkRateLimit("sessionCreate", "u1", 1000 + 11 * 60_000)).not.toThrow();
  });
});
