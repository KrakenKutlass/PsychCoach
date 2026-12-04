import { ADMIN_USER_FILTERS, type AdminUserFilter } from "@psycoach/shared";
import { json, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { listUsers } from "@/server/admin/service";

export const GET = route(async (req: Request) => {
  requireAdmin(req);
  const url = new URL(req.url);
  const f = url.searchParams.get("filter") ?? "all";
  const filter = (ADMIN_USER_FILTERS as readonly string[]).includes(f)
    ? (f as AdminUserFilter)
    : "all";
  return json(
    await listUsers({
      q: url.searchParams.get("q") ?? undefined,
      filter,
      page: Number(url.searchParams.get("page") ?? "1") || 1,
    }),
  );
});
