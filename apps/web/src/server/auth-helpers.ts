import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { HttpError, unauthorized } from "./http";
import { SUSPENDED_MESSAGE } from "./auth";

export interface CurrentUser {
  id: string;
  email: string;
  displayName: string;
  /** Guest account ("Continue as guest"); has no email or password. */
  isGuest: boolean;
}

function toUser(u: {
  id: string;
  email: string;
  displayName?: unknown;
  name?: unknown;
  isAnonymous?: unknown;
}): CurrentUser {
  const displayName = (u.displayName ?? u.name ?? "") as string;
  return { id: u.id, email: u.email, displayName, isGuest: u.isAnonymous === true };
}

function isSuspended(u: object): boolean {
  return (u as { suspendedAt?: unknown }).suspendedAt != null;
}

/**
 * Resolves the authenticated user from cookies (web) or `Authorization: Bearer` (Android).
 * The user id always comes from the server-side session — never from request input.
 */
export async function requireUser(req: Request): Promise<CurrentUser> {
  const session = await getAuth().api.getSession({ headers: req.headers });
  if (!session?.user) throw unauthorized();
  if (isSuspended(session.user)) throw new HttpError(403, "account_suspended", SUSPENDED_MESSAGE);
  return toUser(session.user as never);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.user && !isSuspended(session.user) ? toUser(session.user as never) : null;
}

/** For server components/layouts: redirects to /login when signed out. */
export async function requirePageUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}
