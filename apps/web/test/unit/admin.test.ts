import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { adminConfigIssue } from "@/server/admin/config";
import { createAdminToken, credentialsMatch, verifyAdminToken } from "@/server/admin/session";
import { activeOverridePlan } from "@/server/entitlements";
import { proxy } from "@/proxy";

const creds = { username: "admin", password: "a-long-lan-only-password" };
const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
});

describe("admin configuration", () => {
  it("requires a preset username and a long password, with no default", () => {
    process.env.AUTH_SECRET = "x".repeat(40);
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
    expect(adminConfigIssue()).toMatch(/must both be set/);
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD = "short";
    expect(adminConfigIssue()).toMatch(/at least 12/);
    process.env.ADMIN_PASSWORD = creds.password;
    expect(adminConfigIssue()).toBeNull();
  });
});

describe("admin session tokens", () => {
  it("verifies, expires and rejects tampering", () => {
    process.env.AUTH_SECRET = "x".repeat(40);
    const now = Date.now();
    const token = createAdminToken(now, creds);
    expect(verifyAdminToken(token, now, creds)).toBe(true);
    expect(verifyAdminToken(token, now + 9 * 3600_000, creds)).toBe(false);
    expect(verifyAdminToken(`${token}x`, now, creds)).toBe(false);
    const forgedPayload = Buffer.from(JSON.stringify({ exp: 9_999_999_999 })).toString("base64url");
    expect(verifyAdminToken(`${forgedPayload}.${token.split(".")[1]}`, now, creds)).toBe(false);
    expect(verifyAdminToken(token, now, { ...creds, password: "changed-password-123" })).toBe(
      false,
    );
  });

  it("matches credentials exactly", () => {
    expect(credentialsMatch(creds, creds)).toBe(true);
    expect(credentialsMatch({ ...creds, password: `${creds.password} ` }, creds)).toBe(false);
    expect(credentialsMatch({ ...creds, username: "Admin" }, creds)).toBe(false);
  });
});

describe("plan overrides", () => {
  it("apply until they expire", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(activeOverridePlan(null, now)).toBeNull();
    expect(activeOverridePlan({ plan: "premium", expiresAt: null }, now)).toBe("premium");
    expect(
      activeOverridePlan({ plan: "free", expiresAt: new Date("2026-12-05T00:00:00Z") }, now),
    ).toBe("free");
    expect(
      activeOverridePlan({ plan: "premium", expiresAt: new Date("2026-12-04T11:00:00Z") }, now),
    ).toBeNull();
  });
});

describe("proxy separates the two apps", () => {
  const req = (path: string) => new NextRequest(`http://localhost:3000${path}`);

  it("hides the admin panel from the public app", () => {
    delete process.env.APP_MODE;
    expect(proxy(req("/admin")).status).toBe(404);
    expect(proxy(req("/api/admin/users")).status).toBe(404);
    expect(proxy(req("/")).status).toBe(200);
    expect(proxy(req("/dashboard")).headers.get("location")).toContain("/login?next=%2Fdashboard");
  });

  it("serves only the admin panel in admin mode", () => {
    process.env.APP_MODE = "admin";
    expect(proxy(req("/")).headers.get("location")).toBe("http://localhost:3000/admin");
    expect(proxy(req("/admin/users/abc")).status).toBe(200);
    expect(proxy(req("/api/admin/login")).status).toBe(200);
    expect(proxy(req("/api/health")).status).toBe(200);
    expect(proxy(req("/favicon.ico")).status).toBe(200);
    expect(proxy(req("/dashboard")).status).toBe(404);
    expect(proxy(req("/api/auth/sign-in/email")).status).toBe(404);
    expect(proxy(req("/api/sessions")).status).toBe(404);
  });
});
