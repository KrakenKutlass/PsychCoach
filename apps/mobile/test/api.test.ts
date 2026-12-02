import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ApiError, PsychCoachApi, newClientMessageId, type TokenStore } from "../src/lib/api";

function memoryStore(initial: string | null = null): TokenStore & { value: string | null } {
  const s = {
    value: initial,
    get: async () => s.value,
    set: async (t: string | null) => {
      s.value = t;
    },
  };
  return s;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const usage = {
  plan: "free",
  planName: "Free",
  periodStart: "2026-11-01T00:00:00.000Z",
  limits: {
    monthlySessions: 3,
    maxStudentMessagesPerSession: 30,
    monthlyVoiceMinutes: 0,
    reportDetail: "basic",
    scenarioAccess: "free_tier",
    progressTrends: false,
  },
  used: { sessions: 1, voiceSeconds: 0 },
  remaining: { sessions: 2, voiceSeconds: 0 },
  subscription: null,
};

describe("mobile API client", () => {
  it("stores the bearer token from set-auth-token on sign-in and sends it afterwards", async () => {
    const store = memoryStore();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        json(
          200,
          { token: "tok_body", user: { id: "u1", email: "a@b.c", name: "A" } },
          { "set-auth-token": "tok_header" },
        ),
      )
      .mockResolvedValueOnce(json(200, usage));
    const api = new PsychCoachApi({ baseUrl: "http://api.test/", tokenStore: store, fetchImpl });

    await api.signIn("a@b.c", "password123");
    expect(store.value).toBe("tok_header");
    expect(fetchImpl.mock.calls[0]![0]).toBe("http://api.test/api/auth/sign-in/email");
    expect(fetchImpl.mock.calls[0]![1].headers.authorization).toBeUndefined();

    const u = await api.usage();
    expect(u.plan).toBe("free");
    expect(fetchImpl.mock.calls[1]![1].headers.authorization).toBe("Bearer tok_header");
  });

  it("signs in as a guest with the 18+ confirmation and stores the token", async () => {
    const store = memoryStore();
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      json(
        200,
        {
          token: "guest_tok",
          user: { id: "g1", email: "x@guest.psycoach.invalid", name: "Guest" },
        },
        { "set-auth-token": "guest_tok" },
      ),
    );
    const api = new PsychCoachApi({ baseUrl: "http://api.test", tokenStore: store, fetchImpl });
    await api.signInAsGuest();
    expect(fetchImpl.mock.calls[0]![0]).toBe("http://api.test/api/auth/sign-in/anonymous");
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body)).toEqual({ over18Confirmed: true });
    expect(store.value).toBe("guest_tok");
  });

  it("validates responses against the shared contract", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(200, { ...usage, plan: "platinum" }));
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
    });
    await expect(api.usage()).rejects.toThrow();
  });

  it("retries idempotent GETs after network errors, then succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Network request failed"))
      .mockResolvedValueOnce(json(200, usage));
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
      sleep: async () => {},
    });
    await expect(api.usage()).resolves.toMatchObject({ plan: "free" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("surfaces a network error after exhausting retries", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("offline"));
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
      sleep: async () => {},
    });
    const err = await api.usage().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).isNetwork).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("does not retry non-idempotent session creation", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("offline"));
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
      sleep: async () => {},
    });
    await expect(
      api.createSession({ scenarioId: "x", acknowledgedTrainingNotice: true }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("retries sendMessage with the same clientMessageId (server de-duplicates)", async () => {
    const msg = (id: string, speaker: string, seq: number) => ({
      id,
      speaker,
      content: "hi",
      sequenceNumber: seq,
      createdAt: "2026-11-30T00:00:00.000Z",
    });
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(
        json(201, {
          studentMessage: msg("m1", "STUDENT", 1),
          clientMessage: msg("m2", "CLIENT", 2),
          limits: { maxStudentMessages: 30, studentMessagesUsed: 1 },
          sessionEnded: false,
          endReason: null,
          clientSignal: null,
        }),
      );
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
      sleep: async () => {},
    });
    const res = await api.sendMessage("s1", "hi", "cid12345678");
    expect(res.clientMessage.speaker).toBe("CLIENT");
    const bodies = fetchImpl.mock.calls.map((c) => JSON.parse(c[1].body as string));
    expect(bodies[0].clientMessageId).toBe("cid12345678");
    expect(bodies[1].clientMessageId).toBe("cid12345678");
  });

  it("calls the unauthorized handler on 401 and normalises the error", async () => {
    const onUnauthorized = vi.fn();
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        json(401, { error: { code: "unauthorized", message: "Please sign in to continue." } }),
      );
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: memoryStore("t"),
      fetchImpl,
      onUnauthorized,
    });
    const err = (await api.me().catch((e) => e)) as ApiError;
    expect(err.isUnauthorized).toBe(true);
    expect(err.message).toBe("Please sign in to continue.");
    expect(onUnauthorized).toHaveBeenCalled();
  });

  it("clears the stored token on sign-out even if the network fails", async () => {
    const store = memoryStore("t");
    const api = new PsychCoachApi({
      baseUrl: "http://api.test",
      tokenStore: store,
      fetchImpl: vi.fn().mockRejectedValue(new TypeError("offline")),
    });
    await api.signOut().catch(() => undefined);
    expect(store.value).toBeNull();
  });

  it("generates client message ids accepted by the API schema", () => {
    const id = newClientMessageId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });
});

describe("core navigation", () => {
  const appDir = join(import.meta.dirname, "..", "app");
  it.each([
    ["sign in", "(auth)/sign-in.tsx"],
    ["register", "(auth)/register.tsx"],
    ["dashboard", "(tabs)/index.tsx"],
    ["scenario library", "(tabs)/scenarios.tsx"],
    ["session history", "(tabs)/history.tsx"],
    ["progress", "(tabs)/progress.tsx"],
    ["settings & privacy", "(tabs)/settings.tsx"],
    ["scenario details", "scenario/[id].tsx"],
    ["simulation room", "session/[id].tsx"],
    ["session report", "report/[id].tsx"],
  ])("has a %s screen", (_name, file) => {
    expect(existsSync(join(appDir, file))).toBe(true);
  });
});
