import { AdminLoginRequest } from "@psycoach/shared";
import { HttpError, json, notFound, parseBody, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { adminConfigIssue, adminCredentials, isAdminMode } from "@/server/admin/config";
import { adminCookieHeader, createAdminToken, credentialsMatch } from "@/server/admin/session";
import { audit } from "@/server/admin/service";
import { isSameOrigin } from "@/server/admin/guard";

function clientKey(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export const POST = route(async (req: Request) => {
  if (!isAdminMode()) throw notFound("Page");
  if (!isSameOrigin(req)) {
    throw new HttpError(403, "bad_origin", "This request must come from the admin panel.");
  }
  checkRateLimit("adminLogin", clientKey(req));
  const creds = adminCredentials();
  if (!creds)
    throw new HttpError(503, "admin_not_configured", adminConfigIssue() ?? "Not configured.");
  const body = await parseBody(req, AdminLoginRequest);
  if (!credentialsMatch(body, creds)) {
    await audit("admin.login_failed", null);
    throw new HttpError(401, "invalid_credentials", "Incorrect username or password.");
  }
  await audit("admin.login", null);
  return json(
    { ok: true },
    { headers: { "Set-Cookie": adminCookieHeader(req, createAdminToken()) } },
  );
});
