import { json, route } from "@/server/http";
import { handleStripeWebhook } from "@/server/billing/stripe";

export const dynamic = "force-dynamic";

/** Stripe webhook: signature-verified and idempotent. Requires the raw request body. */
export const POST = route(async (req: Request) => {
  const raw = await req.text();
  const result = await handleStripeWebhook(raw, req.headers.get("stripe-signature"));
  return json({ received: true, ...result });
});
