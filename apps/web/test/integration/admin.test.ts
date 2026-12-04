import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { getAuth } from "@/server/auth";
import { getEntitlements } from "@/server/entitlements";
import * as loginRoute from "@/app/api/admin/login/route";
import * as usersRoute from "@/app/api/admin/users/route";
import * as userRoute from "@/app/api/admin/users/[id]/route";
import * as planRoute from "@/app/api/admin/users/[id]/plan/route";
import * as suspensionRoute from "@/app/api/admin/users/[id]/suspension/route";
import * as passwordRoute from "@/app/api/admin/users/[id]/password/route";
import * as subscriptionRoute from "@/app/api/admin/users/[id]/subscription/route";
import * as usageRoute from "@/app/api/usage/route";
import { authed, createUser, ctx } from "./helpers";

const ORIGIN = "http://localhost:3001";
const USERNAME = "psychcoach-admin";
const PASSWORD = "a-long-lan-only-password";

function adminReq(
  path: string,
  init: { method?: string; body?: unknown; cookie?: string; origin?: string | null } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  return new Request(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

async function signIn(): Promise<string> {
  const res = await loginRoute.POST(
    adminReq("/api/admin/login", {
      method: "POST",
      body: { username: USERNAME, password: PASSWORD },
    }),
    undefined as never,
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie")!;
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("SameSite=Strict");
  return setCookie.split(";")[0]!;
}

function studentSignIn(email: string, password: string) {
  return getAuth().handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  );
}

let cookie: string;

beforeAll(async () => {
  process.env.APP_MODE = "admin";
  process.env.ADMIN_USERNAME = USERNAME;
  process.env.ADMIN_PASSWORD = PASSWORD;
  cookie = await signIn();
});

afterAll(() => {
  delete process.env.APP_MODE;
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
});

afterEach(() => {
  process.env.APP_MODE = "admin";
  delete process.env.COMPLIMENTARY_PREMIUM_EMAILS;
});

describe("admin access", () => {
  it("does not exist outside the admin container", async () => {
    delete process.env.APP_MODE;
    const res = await usersRoute.GET(adminReq("/api/admin/users", { cookie }), undefined as never);
    expect(res.status).toBe(404);
    const login = await loginRoute.POST(
      adminReq("/api/admin/login", {
        method: "POST",
        body: { username: USERNAME, password: PASSWORD },
      }),
      undefined as never,
    );
    expect(login.status).toBe(404);
  });

  it("rejects wrong credentials, missing cookies, forged cookies and foreign origins", async () => {
    const bad = await loginRoute.POST(
      adminReq("/api/admin/login", {
        method: "POST",
        body: { username: USERNAME, password: "wrong-password-123" },
      }),
      undefined as never,
    );
    expect(bad.status).toBe(401);
    expect(bad.headers.get("set-cookie")).toBeNull();

    expect((await usersRoute.GET(adminReq("/api/admin/users"), undefined as never)).status).toBe(
      401,
    );
    const forged = `${cookie.split(".")[0]}.forged-signature`;
    expect(
      (await usersRoute.GET(adminReq("/api/admin/users", { cookie: forged }), undefined as never))
        .status,
    ).toBe(401);

    const user = await createUser("OriginCheck");
    const cross = await planRoute.PUT(
      adminReq(`/api/admin/users/${user.id}/plan`, {
        method: "PUT",
        cookie,
        origin: "http://evil.example",
        body: { plan: "premium", expiresAt: null },
      }),
      ctx(user.id),
    );
    expect(cross.status).toBe(403);
    const noOrigin = await planRoute.PUT(
      adminReq(`/api/admin/users/${user.id}/plan`, {
        method: "PUT",
        cookie,
        origin: null,
        body: { plan: "premium", expiresAt: null },
      }),
      ctx(user.id),
    );
    expect(noOrigin.status).toBe(403);
  });

  it("signs out existing sessions when the admin password changes", async () => {
    process.env.ADMIN_PASSWORD = "a-different-long-password";
    try {
      expect(
        (await usersRoute.GET(adminReq("/api/admin/users", { cookie }), undefined as never)).status,
      ).toBe(401);
    } finally {
      process.env.ADMIN_PASSWORD = PASSWORD;
    }
  });
});

describe("admin user management", () => {
  it("lists and searches users", async () => {
    const user = await createUser("Findable");
    const res = await usersRoute.GET(
      adminReq(`/api/admin/users?q=${encodeURIComponent(user.email)}`, { cookie }),
      undefined as never,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.users[0]).toMatchObject({
      id: user.id,
      plan: "free",
      planSource: "none",
      suspended: false,
    });
  });

  it("sets a plan override that beats Stripe and the complimentary list, then removes it", async () => {
    const user = await createUser("Override");
    const put = await planRoute.PUT(
      adminReq(`/api/admin/users/${user.id}/plan`, {
        method: "PUT",
        cookie,
        body: { plan: "premium", expiresAt: null, note: "Pilot tutor" },
      }),
      ctx(user.id),
    );
    expect(put.status).toBe(200);
    expect((await put.json()).user).toMatchObject({ plan: "premium", planSource: "admin" });
    expect((await getEntitlements(user.id)).plan).toBe("premium");

    // A later Stripe webhook marking the subscription cancelled does not undo the override.
    await prisma.subscription.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        plan: "free",
        status: "canceled",
        providerSubscriptionId: `sub_${user.id}`,
      },
      update: { plan: "free", status: "canceled" },
    });
    expect((await getEntitlements(user.id)).plan).toBe("premium");

    // A Free override wins over the complimentary env list.
    process.env.COMPLIMENTARY_PREMIUM_EMAILS = user.email;
    await planRoute.PUT(
      adminReq(`/api/admin/users/${user.id}/plan`, {
        method: "PUT",
        cookie,
        body: { plan: "free", expiresAt: null },
      }),
      ctx(user.id),
    );
    expect((await getEntitlements(user.id)).plan).toBe("free");

    const del = await planRoute.DELETE(
      adminReq(`/api/admin/users/${user.id}/plan`, { method: "DELETE", cookie, body: {} }),
      ctx(user.id),
    );
    expect(del.status).toBe(200);
    // Back to the env list once the override is gone.
    expect((await getEntitlements(user.id)).plan).toBe("premium");

    const entries = await prisma.adminAuditEntry.findMany({
      where: { targetUserId: user.id },
      orderBy: { createdAt: "asc" },
    });
    expect(entries.map((e) => e.action)).toEqual([
      "plan.override_set",
      "plan.override_set",
      "plan.override_cleared",
    ]);
    expect(entries[0]!.note).toBe("Pilot tutor");
  });

  it("ignores an expired override and rejects a past expiry", async () => {
    const user = await createUser("Expiry");
    const past = await planRoute.PUT(
      adminReq(`/api/admin/users/${user.id}/plan`, {
        method: "PUT",
        cookie,
        body: { plan: "premium", expiresAt: new Date(Date.now() - 60_000).toISOString() },
      }),
      ctx(user.id),
    );
    expect(past.status).toBe(400);
    await prisma.planOverride.create({
      data: { userId: user.id, plan: "premium", expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await getEntitlements(user.id)).plan).toBe("free");
  });

  it("suspends a user (signing them out and blocking sign-in) and reactivates them", async () => {
    const user = await createUser("Suspend");
    expect(
      (await usageRoute.GET(authed(user.token, "/api/usage"), undefined as never)).status,
    ).toBe(200);

    const res = await suspensionRoute.POST(
      adminReq(`/api/admin/users/${user.id}/suspension`, {
        method: "POST",
        cookie,
        body: { reason: "Testing" },
      }),
      ctx(user.id),
    );
    expect(res.status).toBe(200);
    expect(await prisma.authSession.count({ where: { userId: user.id } })).toBe(0);
    expect(
      (await usageRoute.GET(authed(user.token, "/api/usage"), undefined as never)).status,
    ).toBe(401);

    const blocked = await studentSignIn(user.email, "correct-horse-battery");
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).message).toContain("suspended");

    // A session that somehow survives is refused too.
    const fresh = await getAuth()
      .api.signInEmail({
        body: { email: user.email, password: "correct-horse-battery" },
        returnHeaders: true,
      })
      .catch(() => null);
    expect(fresh).toBeNull();

    const back = await suspensionRoute.DELETE(
      adminReq(`/api/admin/users/${user.id}/suspension`, { method: "DELETE", cookie, body: {} }),
      ctx(user.id),
    );
    expect(back.status).toBe(200);
    expect((await studentSignIn(user.email, "correct-horse-battery")).status).toBe(200);
  });

  it("refuses API calls from a suspended user who still holds a session", async () => {
    const user = await createUser("StillSignedIn");
    await prisma.user.update({ where: { id: user.id }, data: { suspendedAt: new Date() } });
    const res = await usageRoute.GET(authed(user.token, "/api/usage"), undefined as never);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("account_suspended");
  });

  it("sets a temporary password and records no password in the audit log", async () => {
    const user = await createUser("Password");
    const res = await passwordRoute.POST(
      adminReq(`/api/admin/users/${user.id}/password`, {
        method: "POST",
        cookie,
        body: { password: "Temporary-Pass-42" },
      }),
      ctx(user.id),
    );
    expect(res.status).toBe(200);
    expect((await studentSignIn(user.email, "correct-horse-battery")).status).toBe(401);
    expect((await studentSignIn(user.email, "Temporary-Pass-42")).status).toBe(200);
    const entry = await prisma.adminAuditEntry.findFirstOrThrow({
      where: { targetUserId: user.id },
    });
    expect(JSON.stringify(entry)).not.toContain("Temporary-Pass-42");
  });

  it("reports when there is no Stripe subscription to cancel", async () => {
    const user = await createUser("NoStripe");
    const res = await subscriptionRoute.DELETE(
      adminReq(`/api/admin/users/${user.id}/subscription`, { method: "DELETE", cookie, body: {} }),
      ctx(user.id),
    );
    expect(res.status).toBe(409);
  });

  it("deletes a user only with a matching typed confirmation, keeping no email in the log", async () => {
    const user = await createUser("Delete");
    const wrong = await userRoute.DELETE(
      adminReq(`/api/admin/users/${user.id}`, {
        method: "DELETE",
        cookie,
        body: { confirmEmail: "nope@x.test" },
      }),
      ctx(user.id),
    );
    expect(wrong.status).toBe(400);
    const ok = await userRoute.DELETE(
      adminReq(`/api/admin/users/${user.id}`, {
        method: "DELETE",
        cookie,
        body: { confirmEmail: user.email.toUpperCase() },
      }),
      ctx(user.id),
    );
    expect(ok.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
    const entry = await prisma.adminAuditEntry.findFirstOrThrow({
      where: { targetUserId: user.id, action: "user.deleted" },
    });
    expect(JSON.stringify(entry)).not.toContain(user.email);
    const missing = await userRoute.GET(
      adminReq(`/api/admin/users/${user.id}`, { cookie }),
      ctx(user.id),
    );
    expect(missing.status).toBe(404);
  });
});
