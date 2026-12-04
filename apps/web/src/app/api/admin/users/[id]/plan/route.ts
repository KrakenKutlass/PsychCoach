import { AdminNoteRequest, AdminSetPlanRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { clearPlanOverride, getUserDetail, setPlanOverride } from "@/server/admin/service";

type Ctx = { params: Promise<{ id: string }> };

/** Sets an admin plan override, which takes priority over Stripe and the complimentary list. */
export const PUT = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await setPlanOverride(id, await parseBody(req, AdminSetPlanRequest));
  return json({ user: await getUserDetail(id) });
});

/** Removes the override; the user falls back to Stripe or the complimentary list. */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await clearPlanOverride(id, (await parseBody(req, AdminNoteRequest)).note);
  return json({ user: await getUserDetail(id) });
});
