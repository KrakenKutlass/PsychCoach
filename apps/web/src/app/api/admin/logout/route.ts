import { json, notFound, route } from "@/server/http";
import { isAdminMode } from "@/server/admin/config";
import { adminCookieHeader } from "@/server/admin/session";

export const POST = route(async (req: Request) => {
  if (!isAdminMode()) throw notFound("Page");
  return json({ ok: true }, { headers: { "Set-Cookie": adminCookieHeader(req, null) } });
});
