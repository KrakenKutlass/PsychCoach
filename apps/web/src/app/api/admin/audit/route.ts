import { json, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { listAudit } from "@/server/admin/service";

export const GET = route(async (req: Request) => {
  requireAdmin(req);
  return json(await listAudit(Number(new URL(req.url).searchParams.get("page") ?? "1") || 1));
});
