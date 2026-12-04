import { AdminDeleteUserRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { deleteUser, getUserDetail } from "@/server/admin/service";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  return json({ user: await getUserDetail((await params).id) });
});

export const DELETE = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const body = await parseBody(req, AdminDeleteUserRequest);
  await deleteUser((await params).id, body.confirmEmail, body.note);
  return json({ ok: true });
});
