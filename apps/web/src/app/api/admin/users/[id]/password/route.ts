import { AdminSetPasswordRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { setTemporaryPassword } from "@/server/admin/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const body = await parseBody(req, AdminSetPasswordRequest);
  await setTemporaryPassword((await params).id, body.password, body.note);
  return json({ ok: true });
});
