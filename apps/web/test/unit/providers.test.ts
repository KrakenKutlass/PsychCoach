import { describe, expect, it, vi } from "vitest";
import {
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
    expect(createProvider(undefined, "k", undefined)).toBeNull();
    expect(createProvider("mock", "k", undefined)).toBeNull();
    expect(createProvider("openai", undefined, undefined)).toBeNull();
    expect(createProvider("openai", "k", undefined)?.id).toBe("openai");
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
