import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { getAuth } from "@/server/auth";
import { createSession } from "@/server/sessions/service";
import * as usageRoute from "@/app/api/usage/route";
import * as meRoute from "@/app/api/me/route";
import { authed } from "./helpers";

const authRequest = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  getAuth().handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );

async function guest() {
  const res = await authRequest("/sign-in/anonymous", { over18Confirmed: true });
  expect(res.status).toBe(200);
  const token = res.headers.get("set-auth-token")!;
  const { user } = await res.json();
  return { token, id: user.id as string };
}

afterEach(() => {
  delete process.env.GUEST_ACCESS_ENABLED;
});

describe("guest access", () => {
  it("requires the 18+ confirmation", async () => {
    const res = await authRequest("/sign-in/anonymous", {});
    expect(res.status).toBe(400);
  });

  it("creates a Free-plan guest that can practise the free scenario only", async () => {
    const g = await guest();
    const row = await prisma.user.findUniqueOrThrow({ where: { id: g.id } });
    expect(row).toMatchObject({ isAnonymous: true, over18Confirmed: true, displayName: "Guest" });

    const usage = await (
      await usageRoute.GET(authed(g.token, "/api/usage"), undefined as never)
    ).json();
    expect(usage.plan).toBe("free");
    const me = await (await meRoute.GET(authed(g.token, "/api/me"), undefined as never)).json();
    expect(me.user).toMatchObject({ isGuest: true, email: "" });

    await expect(
      createSession(g.id, {
        scenarioId: "anxious-student",
        interactionMode: "TEXT",
        acknowledgedTrainingNotice: true,
      }),
    ).resolves.toMatchObject({ status: "ACTIVE" });
    await expect(
      createSession(g.id, {
        scenarioId: "inner-critic",
        interactionMode: "TEXT",
        acknowledgedTrainingNotice: true,
      }),
    ).rejects.toMatchObject({ code: "upgrade_required" });
  });

  it("moves the guest's sessions to the new account when the guest registers", async () => {
    const g = await guest();
    const s = await createSession(g.id, {
      scenarioId: "anxious-student",
      interactionMode: "TEXT",
      acknowledgedTrainingNotice: true,
    });
    const res = await authRequest(
      "/sign-up/email",
      {
        email: `linked-${Date.now()}@test.local`,
        password: "correct-horse-battery",
        name: "Linked",
        over18Confirmed: true,
      },
      { authorization: `Bearer ${g.token}` },
    );
    expect(res.status).toBe(200);
    const { user } = await res.json();
    expect((await prisma.session.findUniqueOrThrow({ where: { id: s.id } })).userId).toBe(user.id);
    expect(await prisma.user.findUnique({ where: { id: g.id } })).toBeNull();
  });

  it("can be switched off with GUEST_ACCESS_ENABLED=false", async () => {
    process.env.GUEST_ACCESS_ENABLED = "false";
    const res = await authRequest("/sign-in/anonymous", { over18Confirmed: true });
    expect(res.status).toBe(404);
  });
});

describe("trusted origins", () => {
  const signUp = (origin: string, host: string) =>
    getAuth().handler(
      new Request(`http://${host}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin, host },
        body: JSON.stringify({
          email: `origin-${Date.now()}-${Math.random().toString(36).slice(2)}@test.local`,
          password: "correct-horse-battery",
          name: "Origin",
          over18Confirmed: true,
        }),
      }),
    );

  it("accepts same-origin requests from an address other than APP_URL (e.g. LAN IP or port)", async () => {
    expect((await signUp("http://192.168.1.20:3000", "192.168.1.20:3000")).status).toBe(200);
    expect((await signUp("http://127.0.0.1:8080", "127.0.0.1:8080")).status).toBe(200);
  });

  it("still rejects cross-site origins", async () => {
    const res = await signUp("https://evil.example", "localhost:3000");
    expect(res.status).toBe(403);
  });
});
