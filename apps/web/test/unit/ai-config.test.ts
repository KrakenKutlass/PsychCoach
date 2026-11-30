import { afterEach, describe, expect, it, vi } from "vitest";

const BASE = {
  DATABASE_URL: "postgresql://x",
  AUTH_SECRET: "x".repeat(40),
};

async function load(vars: Record<string, string>) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries({ ...BASE, ...vars })) vi.stubEnv(k, v);
  return import("@/server/ai/config");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AI provider configuration from environment", () => {
  it("configures a local-network model entirely from env vars", async () => {
    const c = await load({
      AI_TEXT_PROVIDER: "ollama",
      AI_TEXT_BASE_URL: "http://192.168.1.50:11434/v1",
      AI_TEXT_MODEL: "qwen2.5:14b",
    });
    expect(c.getSimulatorProvider()).toMatchObject({
      id: "openai-compatible",
      model: "qwen2.5:14b",
    });
    // Feedback reuses the text provider when no assessment provider is set.
    expect(c.getAssessorProvider()).toMatchObject({
      id: "openai-compatible",
      model: "qwen2.5:14b",
    });
    expect(c.simulatorInfo()).toMatchObject({ mock: false });
  });

  it("lets feedback use a different local model", async () => {
    const c = await load({
      AI_TEXT_PROVIDER: "local",
      AI_TEXT_BASE_URL: "http://192.168.1.50:11434/v1",
      AI_TEXT_MODEL: "small-model",
      AI_ASSESSMENT_MODEL: "big-model",
    });
    expect(c.getAssessorProvider()?.model).toBe("big-model");
  });

  it("never sends the hosted key or base URL to a different assessment provider", async () => {
    const c = await load({
      AI_TEXT_PROVIDER: "openai",
      AI_TEXT_API_KEY: "sk-hosted",
      AI_TEXT_MODEL: "gpt-4.1-mini",
      AI_ASSESSMENT_PROVIDER: "vllm",
    });
    // No AI_ASSESSMENT_BASE_URL/MODEL given: misconfigured -> falls back to the demo assessor
    // instead of borrowing the OpenAI settings.
    expect(c.getAssessorProvider()).toBeNull();
    expect(c.assessorInfo()).toEqual({ provider: "mock", mock: true });
  });

  it("parses AI_TEXT_EXTRA_BODY as JSON and rejects non-objects", async () => {
    const ok = await load({
      AI_TEXT_PROVIDER: "vllm",
      AI_TEXT_BASE_URL: "http://utvllm.example:8000",
      AI_TEXT_MODEL: "radiance/qwen-test",
      AI_TEXT_EXTRA_BODY: '{"chat_template_kwargs":{"enable_thinking":false}}',
    });
    expect(ok.getSimulatorProvider()).not.toBeNull();
    const bad = await load({
      AI_TEXT_PROVIDER: "vllm",
      AI_TEXT_BASE_URL: "http://utvllm.example:8000",
      AI_TEXT_MODEL: "m",
      AI_TEXT_EXTRA_BODY: "[1,2]",
    });
    expect(() => bad.getSimulatorProvider()).toThrow(/AI_TEXT_EXTRA_BODY/);
  });

  it("explains why a configured provider falls back to demo mode", async () => {
    const c = await load({
      AI_TEXT_PROVIDER: "vllm",
      AI_TEXT_BASE_URL: "http://utvllm.example:8000",
    });
    expect(c.providerIssues().text).toBe("AI_TEXT_PROVIDER=vllm needs AI_TEXT_MODEL");
    const u = await load({ AI_TEXT_PROVIDER: "vlm" });
    expect(u.providerIssues().text).toMatch(/Unknown AI_TEXT_PROVIDER "vlm"/);
    const k = await load({ AI_TEXT_PROVIDER: "openai" });
    expect(k.providerIssues().text).toBe("AI_TEXT_PROVIDER=openai needs AI_TEXT_API_KEY");
    const none = await load({});
    expect(none.providerIssues()).toEqual({ text: null, assessment: null });
  });

  it("rejects a malformed base URL at startup", async () => {
    const c = await load({
      AI_TEXT_PROVIDER: "local",
      AI_TEXT_BASE_URL: "not a url",
      AI_TEXT_MODEL: "m",
    });
    expect(() => c.getSimulatorProvider()).toThrow(/AI_TEXT_BASE_URL/);
  });
});
