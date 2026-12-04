/**
 * Admin panel configuration. The panel exists only in a container started with APP_MODE=admin,
 * and its single login is preset through ADMIN_USERNAME and ADMIN_PASSWORD. There is no default
 * password: without both values the admin container refuses to start (see instrumentation.ts).
 */
export const ADMIN_MIN_PASSWORD_LENGTH = 12;

export function isAdminMode(): boolean {
  return process.env.APP_MODE?.trim().toLowerCase() === "admin";
}

export interface AdminCredentials {
  username: string;
  password: string;
}

/** Returns a human-readable problem with the admin configuration, or null when it is usable. */
export function adminConfigIssue(): string | null {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) {
    return "ADMIN_USERNAME and ADMIN_PASSWORD must both be set for the admin panel.";
  }
  if (password.length < ADMIN_MIN_PASSWORD_LENGTH) {
    return `ADMIN_PASSWORD must be at least ${ADMIN_MIN_PASSWORD_LENGTH} characters.`;
  }
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
    return "AUTH_SECRET must be set (at least 32 characters); it signs admin sessions.";
  }
  return null;
}

export function adminCredentials(): AdminCredentials | null {
  if (adminConfigIssue()) return null;
  return { username: process.env.ADMIN_USERNAME!.trim(), password: process.env.ADMIN_PASSWORD! };
}
