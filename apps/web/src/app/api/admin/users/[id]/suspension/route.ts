import { AdminNoteRequest, AdminSuspendRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { getUserDetail, reactivateUser, suspendUser } from "@/server/admin/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await suspendUser(id, (await parseBody(req, AdminSuspendRequest)).reason);
  return json({ user: await getUserDetail(id) });
});

export const DELETE = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await reactivateUser(id, (await parseBody(req, AdminNoteRequest)).note);
  return json({ user: await getUserDetail(id) });
});
