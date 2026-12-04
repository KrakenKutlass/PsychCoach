import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { selfOrigin } from "../auth";
import { HttpError, notFound as notFoundError } from "../http";
import { isAdminMode } from "./config";
import { ADMIN_COOKIE, readCookie, verifyAdminToken } from "./session";

/** True when the request's Origin header is this server's own origin (CSRF protection). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return origin === (selfOrigin(req) ?? new URL(req.url).origin);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Guards every admin API route. Outside the admin container the routes do not exist (404), the
 * admin cookie must be valid, and state-changing requests must come from the panel's own origin.
 */
export function requireAdmin(req: Request): void {
  if (!isAdminMode()) throw notFoundError("Page");
  if (!SAFE_METHODS.has(req.method)) {
    if (!isSameOrigin(req)) {
      throw new HttpError(403, "bad_origin", "This request must come from the admin panel.");
    }
  }
  if (!verifyAdminToken(readCookie(req.headers.get("cookie"), ADMIN_COOKIE))) {
    throw new HttpError(401, "admin_unauthorized", "Please sign in to the admin panel.");
  }
}

/** For admin pages (server components). */
export async function requireAdminPage(): Promise<void> {
  if (!isAdminMode()) notFound();
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!verifyAdminToken(token)) redirect("/admin/login");
}

export async function isAdminSignedIn(): Promise<boolean> {
  return verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
}
