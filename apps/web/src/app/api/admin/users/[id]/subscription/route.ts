import { AdminNoteRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { cancelStripeSubscription, getUserDetail } from "@/server/admin/service";

type Ctx = { params: Promise<{ id: string }> };

/** Cancels the user's Stripe subscription immediately. */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await cancelStripeSubscription(id, (await parseBody(req, AdminNoteRequest)).note);
  return json({ user: await getUserDetail(id) });
});
