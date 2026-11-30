import { describe, expect, it } from "vitest";
import { SessionDetailDTOSchema, UsageDTOSchema } from "@psycoach/shared";
import * as sessionsRoute from "@/app/api/sessions/route";
import * as sessionRoute from "@/app/api/sessions/[id]/route";
import * as messagesRoute from "@/app/api/sessions/[id]/messages/route";
import * as scenariosRoute from "@/app/api/scenarios/route";
import * as usageRoute from "@/app/api/usage/route";
import * as voiceRoute from "@/app/api/voice/session/route";
import * as healthRoute from "@/app/api/health/route";
import { authed, createUser, ctx } from "./helpers";

const anon = (url: string, init: RequestInit = {}) =>
  new Request(`http://localhost:3000${url}`, {
    ...init,
    headers: { "content-type": "application/json" },
  });

describe("API authentication and authorisation", () => {
  it("rejects unauthenticated requests", async () => {
    expect((await sessionsRoute.GET(anon("/api/sessions"), undefined as never)).status).toBe(401);
    expect((await scenariosRoute.GET(anon("/api/scenarios"), undefined as never)).status).toBe(401);
    expect((await usageRoute.GET(anon("/api/usage"), undefined as never)).status).toBe(401);
    expect(
      (
        await sessionsRoute.POST(
          anon("/api/sessions", { method: "POST", body: "{}" }),
          undefined as never,
        )
      ).status,
    ).toBe(401);
  });

  it("rejects forged bearer tokens", async () => {
    const res = await usageRoute.GET(authed("not-a-real-token", "/api/usage"), undefined as never);
    expect(res.status).toBe(401);
  });

  it("serves the health endpoint without auth", async () => {
    const res = await healthRoute.GET();
    expect(res.status).toBe(200);
    expect((await res.json()).providers.text.mock).toBe(true);
  });

  it("supports the full text journey over HTTP with bearer auth (Android contract)", async () => {
    const u = await createUser("Http");
    const usage = UsageDTOSchema.parse(
      await (await usageRoute.GET(authed(u.token, "/api/usage"), undefined as never)).json(),
    );
    expect(usage.plan).toBe("free");

    const list = await (
      await scenariosRoute.GET(
        authed(u.token, "/api/scenarios?difficulty=beginner"),
        undefined as never,
      )
    ).json();
    expect(list.scenarios.map((s: { slug: string }) => s.slug).sort()).toEqual([
      "anxious-student",
      "relationship-breakdown",
    ]);

    const bad = await sessionsRoute.POST(
      authed(u.token, "/api/sessions", {
        method: "POST",
        body: JSON.stringify({ scenarioId: "anxious-student" }),
      }),
      undefined as never,
    );
    expect(bad.status).toBe(400); // acknowledgement of the training notice is required

    const created = await sessionsRoute.POST(
      authed(u.token, "/api/sessions", {
        method: "POST",
        body: JSON.stringify({ scenarioId: "anxious-student", acknowledgedTrainingNotice: true }),
      }),
      undefined as never,
    );
    expect(created.status).toBe(201);
    const session = SessionDetailDTOSchema.parse((await created.json()).session);

    const msg = await messagesRoute.POST(
      authed(u.token, `/api/sessions/${session.id}/messages`, {
        method: "POST",
        body: JSON.stringify({
          content: "Hello Leah, what brings you here?",
          clientMessageId: "cid-http-00001",
        }),
      }),
      ctx(session.id),
    );
    expect(msg.status).toBe(201);
    expect((await msg.json()).clientMessage.speaker).toBe("CLIENT");

    const tooLong = await messagesRoute.POST(
      authed(u.token, `/api/sessions/${session.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: "x".repeat(2001), clientMessageId: "cid-http-00002" }),
      }),
      ctx(session.id),
    );
    expect(tooLong.status).toBe(400);

    const other = await createUser("Intruder");
    expect(
      (await sessionRoute.GET(authed(other.token, `/api/sessions/${session.id}`), ctx(session.id)))
        .status,
    ).toBe(404);
    expect(
      (
        await sessionRoute.DELETE(
          authed(other.token, `/api/sessions/${session.id}`),
          ctx(session.id),
        )
      ).status,
    ).toBe(404);

    const voice = await (
      await voiceRoute.POST(
        authed(u.token, "/api/voice/session", {
          method: "POST",
          body: JSON.stringify({ sessionId: session.id }),
        }),
        undefined as never,
      )
    ).json();
    expect(voice).toMatchObject({ available: false, reason: "not_configured" });
  });

  it("does not allow a client-supplied userId or plan to change entitlements", async () => {
    const u = await createUser("Spoof");
    const res = await sessionsRoute.POST(
      authed(u.token, "/api/sessions", {
        method: "POST",
        body: JSON.stringify({
          scenarioId: "inner-critic",
          acknowledgedTrainingNotice: true,
          userId: "someone-else",
          plan: "premium",
        }),
      }),
      undefined as never,
    );
    expect(res.status).toBe(402);
  });
});
