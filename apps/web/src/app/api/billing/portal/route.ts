import { requireUser } from "@/server/auth-helpers";
import { json, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { createPortalSession } from "@/server/billing/stripe";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("billing", user.id);
  return json({ url: await createPortalSession(user.id) });
});
