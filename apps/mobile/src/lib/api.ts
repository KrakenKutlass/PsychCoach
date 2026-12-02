import { z, type ZodType } from "zod";
import {
  AssessmentResponseSchema,
  MeDTOSchema,
  ProgressDTOSchema,
  ScenarioDetailDTOSchema,
  ScenarioSummaryDTOSchema,
  SendMessageResponseSchema,
  SessionDetailDTOSchema,
  SessionSummaryDTOSchema,
  UsageDTOSchema,
  VoiceSessionResponseSchema,
  type CreateSessionRequest,
  type ScenarioFilters,
} from "@psycoach/shared";

/** Persists the session token. On device this is backed by expo-secure-store (Android Keystore). */
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string | null): Promise<void>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
  get isNetwork() {
    return this.status === 0;
  }
  get isUnauthorized() {
    return this.status === 401;
  }
}

interface RequestOptions<T> {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  schema?: ZodType<T>;
  /** Retry on network failure / 502 / 503. Only for idempotent calls. */
  retries?: number;
  auth?: boolean;
  /** Per-request timeout override (ms). */
  timeoutMs?: number;
}

export interface ApiClientOptions {
  baseUrl: string;
  tokenStore: TokenStore;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onUnauthorized?: () => void;
  sleep?: (ms: number) => Promise<void>;
}

const AuthResponseSchema = z.object({
  token: z.string().optional(),
  user: z.object({ id: z.string(), email: z.string(), name: z.string().optional() }),
});

/**
 * Typed client for the shared PsychCoach backend. Uses `Authorization: Bearer` (never cookies) and
 * validates every response against the same Zod contract as the web app.
 */
export class PsychCoachApi {
  private fetchImpl: typeof fetch;
  private timeoutMs: number;
  private sleep: (ms: number) => Promise<void>;

  constructor(private opts: ApiClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 20_000;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  get baseUrl() {
    return this.opts.baseUrl.replace(/\/$/, "");
  }

  private async raw(
    path: string,
    init: { method: string; body?: unknown; auth: boolean; timeoutMs?: number },
  ): Promise<Response> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body !== undefined) headers["content-type"] = "application/json";
    if (init.auth) {
      const token = await this.opts.tokenStore.get();
      if (token) headers.authorization = `Bearer ${token}`;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? this.timeoutMs);
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: init.method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });
    } catch {
      throw new ApiError(
        0,
        "network_error",
        "Can't reach PsychCoach. Check your connection and try again.",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async request<T>(path: string, o: RequestOptions<T> = {}): Promise<T> {
    const method = o.method ?? "GET";
    const attempts = 1 + (o.retries ?? (method === "GET" ? 2 : 0));
    let lastError: ApiError | null = null;
    for (let i = 0; i < attempts; i++) {
      if (i > 0) await this.sleep(400 * 2 ** (i - 1));
      try {
        const res = await this.raw(path, {
          method,
          body: o.body,
          auth: o.auth ?? true,
          timeoutMs: o.timeoutMs,
        });
        const text = await res.text();
        let data: unknown = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = null;
        }
        if (!res.ok) {
          const err =
            (data as { error?: { code?: string; message?: string }; message?: string } | null) ??
            {};
          const e = new ApiError(
            res.status,
            err.error?.code ?? "error",
            err.error?.message ?? err.message ?? "Something went wrong.",
          );
          if (res.status === 401) this.opts.onUnauthorized?.();
          if (res.status === 502 || res.status === 503) {
            lastError = e;
            continue;
          }
          throw e;
        }
        return o.schema ? o.schema.parse(data) : (data as T);
      } catch (e) {
        if (e instanceof ApiError && e.isNetwork) {
          lastError = e;
          continue;
        }
        throw e;
      }
    }
    throw lastError ?? new ApiError(0, "network_error", "Request failed.");
  }

  /* ------------------------------- Auth ------------------------------- */

  private async authCall(path: string, body: unknown) {
    const res = await this.raw(path, { method: "POST", body, auth: false });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const message = (data as { message?: string } | null)?.message;
      throw new ApiError(
        res.status,
        "auth_error",
        res.status === 429
          ? "Too many attempts. Please wait and try again."
          : (message ?? "Sign-in failed."),
      );
    }
    // Better Auth's bearer plugin returns the session token in this header.
    const token = res.headers.get("set-auth-token") ?? AuthResponseSchema.parse(data).token ?? null;
    if (!token) throw new ApiError(500, "auth_error", "No session token returned.");
    await this.opts.tokenStore.set(token);
    return AuthResponseSchema.parse(data).user;
  }

  signIn(email: string, password: string) {
    return this.authCall("/api/auth/sign-in/email", { email, password });
  }

  /** Temporary Free-plan guest account (no email/password). Requires the 18+ confirmation. */
  signInAsGuest() {
    return this.authCall("/api/auth/sign-in/anonymous", { over18Confirmed: true });
  }

  signUp(input: { name: string; email: string; password: string; over18Confirmed: true }) {
    return this.authCall("/api/auth/sign-up/email", input);
  }

  async signOut() {
    try {
      await this.raw("/api/auth/sign-out", { method: "POST", body: {}, auth: true });
    } finally {
      await this.opts.tokenStore.set(null);
    }
  }

  requestPasswordReset(email: string) {
    return this.request("/api/auth/request-password-reset", {
      method: "POST",
      body: { email, redirectTo: "/reset-password" },
      auth: false,
    });
  }

  /* ----------------------------- Resources ---------------------------- */

  health() {
    return this.request<{ status: string }>("/api/health", { auth: false });
  }
  me() {
    return this.request("/api/me", { schema: MeDTOSchema });
  }
  updateMe(body: Record<string, unknown>) {
    return this.request("/api/me", { method: "PATCH", body, schema: MeDTOSchema });
  }
  usage() {
    return this.request("/api/usage", { schema: UsageDTOSchema });
  }
  progress() {
    return this.request("/api/progress", { schema: ProgressDTOSchema });
  }
  scenarios(filters: ScenarioFilters = {}) {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v) as [string, string][],
    ).toString();
    return this.request(`/api/scenarios${qs ? `?${qs}` : ""}`, {
      schema: z.object({ scenarios: z.array(ScenarioSummaryDTOSchema) }),
    }).then((r) => r.scenarios);
  }
  scenario(id: string) {
    return this.request(`/api/scenarios/${encodeURIComponent(id)}`, {
      schema: z.object({ scenario: ScenarioDetailDTOSchema }),
    }).then((r) => r.scenario);
  }
  sessions(params: { status?: "ACTIVE" | "COMPLETED"; limit?: number } = {}) {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    ).toString();
    return this.request(`/api/sessions${qs ? `?${qs}` : ""}`, {
      schema: z.object({ sessions: z.array(SessionSummaryDTOSchema) }),
    }).then((r) => r.sessions);
  }
  createSession(input: CreateSessionRequest) {
    return this.request("/api/sessions", {
      method: "POST",
      body: input,
      schema: z.object({ session: SessionDetailDTOSchema }),
    }).then((r) => r.session);
  }
  session(id: string) {
    return this.request(`/api/sessions/${id}`, {
      schema: z.object({ session: SessionDetailDTOSchema }),
    }).then((r) => r.session);
  }
  /** Safe to retry: the server de-duplicates by clientMessageId. */
  sendMessage(sessionId: string, content: string, clientMessageId: string) {
    return this.request(`/api/sessions/${sessionId}/messages`, {
      method: "POST",
      body: { content, clientMessageId },
      schema: SendMessageResponseSchema,
      retries: 2,
      // Self-hosted models can take a while to reply.
      timeoutMs: 150_000,
    });
  }
  completeSession(id: string) {
    return this.request<{ status: string; assessmentStatus: string }>(
      `/api/sessions/${id}/complete`,
      { method: "POST", retries: 2 },
    );
  }
  assessment(id: string) {
    return this.request(`/api/sessions/${id}/assessment`, { schema: AssessmentResponseSchema });
  }
  retryAssessment(id: string) {
    return this.request(`/api/sessions/${id}/assess`, { method: "POST" });
  }
  deleteSession(id: string) {
    return this.request(`/api/sessions/${id}`, { method: "DELETE" });
  }
  deleteAllSessions() {
    return this.request<{ deleted: number }>("/api/sessions", { method: "DELETE" });
  }
  voiceSession(sessionId: string) {
    return this.request("/api/voice/session", {
      method: "POST",
      body: { sessionId },
      schema: VoiceSessionResponseSchema,
    });
  }
}

export function newClientMessageId(
  random: () => string = () => Math.random().toString(36).slice(2, 12),
) {
  return `${Date.now().toString(36)}${random()}${random()}`
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 40);
}
