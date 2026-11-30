import { requireUser } from "@/server/auth-helpers";
import { json, route } from "@/server/http";
import { deleteSession, getSessionDetail } from "@/server/sessions/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  const { id } = await params;
  return json({ session: await getSessionDetail(user.id, id) });
});

export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  const { id } = await params;
  await deleteSession(user.id, id);
  return json({ deleted: true });
});
