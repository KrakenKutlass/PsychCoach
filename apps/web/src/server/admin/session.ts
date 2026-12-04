import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { adminCredentials, type AdminCredentials } from "./config";

export const ADMIN_COOKIE = "psychcoach_admin";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** Constant-time comparison that does not leak the length of the expected value. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export function credentialsMatch(
  given: { username: string; password: string },
  expected: AdminCredentials,
): boolean {
  // Evaluate both so timing does not reveal which field was wrong.
  const userOk = safeEqual(given.username.trim(), expected.username);
  const passOk = safeEqual(given.password, expected.password);
  return userOk && passOk;
}

/**
 * The signing key depends on AUTH_SECRET and the configured credentials, so changing the admin
 * username or password signs out every existing admin session.
 */
function signingKey(creds: AdminCredentials): Buffer {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "")
    .update(`psychcoach-admin-session\u0000${creds.username}\u0000${creds.password}`)
    .digest();
}

function sign(payload: string, creds: AdminCredentials): string {
  return createHmac("sha256", signingKey(creds)).update(payload).digest("base64url");
}

export function createAdminToken(now = Date.now(), creds = adminCredentials()): string {
  if (!creds) throw new Error("Admin panel is not configured.");
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(now / 1000) + ADMIN_SESSION_SECONDS }),
  ).toString("base64url");
  return `${payload}.${sign(payload, creds)}`;
}

export function verifyAdminToken(
  token: string | undefined | null,
  now = Date.now(),
  creds = adminCredentials(),
): boolean {
  if (!token || !creds) return false;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return false;
  if (!safeEqual(sig, sign(payload, creds))) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof exp === "number" && exp * 1000 > now;
  } catch {
    return false;
  }
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function isHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return (proto ?? new URL(req.url).protocol.replace(":", "")) === "https";
}

export function adminCookieHeader(req: Request, token: string | null): string {
  const attrs = [
    `${ADMIN_COOKIE}=${token ?? ""}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${token ? ADMIN_SESSION_SECONDS : 0}`,
  ];
  if (isHttps(req)) attrs.push("Secure");
  return attrs.join("; ");
}
