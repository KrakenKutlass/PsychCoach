import Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { env, isStripeConfigured } from "../env";
import { HttpError } from "../http";
import { logger } from "../logger";

let client: Stripe | null = null;

export function getStripe(): Stripe {
  const key = env().STRIPE_SECRET_KEY;
  if (!key)
    throw new HttpError(
      503,
      "billing_not_configured",
      "Billing is not configured in this environment (demo mode).",
    );
  if (!client) client = new Stripe(key, { appInfo: { name: "PsychCoach" } });
  return client;
}

async function getOrCreateCustomer(user: { id: string; email: string }) {
  const sub = await prisma.subscription.findUnique({ where: { userId: user.id } });
  if (sub?.providerCustomerId) return sub.providerCustomerId;
  const customer = await getStripe().customers.create({
    email: user.email,
    metadata: { userId: user.id },
  });
  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: { userId: user.id, providerCustomerId: customer.id },
    update: { providerCustomerId: customer.id },
  });
  return customer.id;
}

export async function createCheckoutSession(user: { id: string; email: string }) {
  if (!isStripeConfigured())
    throw new HttpError(
      503,
      "billing_not_configured",
      "Billing is not configured in this environment (demo mode).",
    );
  const e = env();
  const customer = await getOrCreateCustomer(user);
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [{ price: e.STRIPE_PRICE_PREMIUM_MONTHLY!, quantity: 1 }],
    subscription_data: { metadata: { userId: user.id, plan: "premium" } },
    allow_promotion_codes: true,
    success_url: `${e.APP_URL}/billing?checkout=success`,
    cancel_url: `${e.APP_URL}/billing?checkout=cancelled`,
  });
  if (!session.url) throw new HttpError(502, "billing_error", "Could not start checkout.");
  return session.url;
}

export async function createPortalSession(userId: string) {
  if (!isStripeConfigured())
    throw new HttpError(
      503,
      "billing_not_configured",
      "Billing is not configured in this environment (demo mode).",
    );
  const sub = await prisma.subscription.findUnique({ where: { userId } });
  if (!sub?.providerCustomerId)
    throw new HttpError(404, "no_customer", "No billing account found. Subscribe first.");
  const portal = await getStripe().billingPortal.sessions.create({
    customer: sub.providerCustomerId,
    return_url: `${env().APP_URL}/billing`,
  });
  return portal.url;
}

/** Normalises a Stripe subscription into our record. Period end lives on items in recent API versions. */
export function subscriptionFields(sub: Stripe.Subscription) {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const periodEnd = sub.items?.data?.[0]?.current_period_end ?? legacy ?? null;
  const active = ["active", "trialing", "past_due"].includes(sub.status);
  return {
    providerSubscriptionId: sub.id,
    providerCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    plan: active ? "premium" : "free",
    status: sub.status,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
    cancelAtPeriodEnd: !!sub.cancel_at_period_end,
  };
}

async function resolveUserId(
  sub: Stripe.Subscription,
  fields: ReturnType<typeof subscriptionFields>,
) {
  const metaUser = sub.metadata?.userId;
  if (metaUser && (await prisma.user.findUnique({ where: { id: metaUser }, select: { id: true } })))
    return metaUser;
  const byCustomer = await prisma.subscription.findUnique({
    where: { providerCustomerId: fields.providerCustomerId },
  });
  return byCustomer?.userId ?? null;
}

export interface WebhookDeps {
  retrieveSubscription: (id: string) => Promise<Stripe.Subscription>;
}

async function applySubscription(sub: Stripe.Subscription) {
  const fields = subscriptionFields(sub);
  const userId = await resolveUserId(sub, fields);
  if (!userId) {
    logger.warn("billing.webhook_unknown_customer", { subscription: sub.id });
    return;
  }
  await prisma.subscription.upsert({
    where: { userId },
    create: { userId, ...fields },
    update: fields,
  });
  logger.info("billing.subscription_synced", { userId, status: fields.status, plan: fields.plan });
}

/**
 * Verifies the Stripe signature, then processes each event at most once (WebhookEvent primary key).
 * The event id is recorded only after successful processing, so failures are retried by Stripe.
 */
export async function handleStripeWebhook(
  rawBody: string,
  signature: string | null,
  deps?: WebhookDeps,
) {
  const secret = env().STRIPE_WEBHOOK_SECRET;
  if (!secret)
    throw new HttpError(503, "billing_not_configured", "Webhook secret is not configured.");
  if (!signature) throw new HttpError(400, "invalid_signature", "Missing Stripe signature.");
  let event: Stripe.Event;
  try {
    // constructEvent is a pure HMAC check; a dummy key is fine when only verifying.
    const verifier = client ?? new Stripe(env().STRIPE_SECRET_KEY ?? "sk_test_verify_only");
    event = verifier.webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    throw new HttpError(400, "invalid_signature", "Invalid Stripe signature.");
  }

  const already = await prisma.webhookEvent.findUnique({ where: { id: event.id } });
  if (already) return { duplicate: true, type: event.type };

  const retrieve =
    deps?.retrieveSubscription ?? ((id: string) => getStripe().subscriptions.retrieve(id));
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      const userId = s.client_reference_id;
      const customer = typeof s.customer === "string" ? s.customer : s.customer?.id;
      if (
        userId &&
        customer &&
        (await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))
      ) {
        await prisma.subscription.upsert({
          where: { userId },
          create: { userId, providerCustomerId: customer },
          update: { providerCustomerId: customer },
        });
      }
      const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
      if (subId) await applySubscription(await retrieve(subId));
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await applySubscription(event.data.object as Stripe.Subscription);
      break;
    default:
      break;
  }

  try {
    await prisma.webhookEvent.create({
      data: { id: event.id, provider: "stripe", type: event.type },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
      return { duplicate: true, type: event.type };
    throw err;
  }
  return { duplicate: false, type: event.type };
}

/** Called before account deletion so a deleted user isn't billed again. */
export async function cancelSubscriptionsForUser(userId: string) {
  const sub = await prisma.subscription.findUnique({ where: { userId } });
  if (!sub?.providerSubscriptionId || !env().STRIPE_SECRET_KEY) return;
  if (!["active", "trialing", "past_due", "incomplete"].includes(sub.status)) return;
  try {
    await getStripe().subscriptions.cancel(sub.providerSubscriptionId);
  } catch (err) {
    logger.error("billing.cancel_on_delete_failed", {
      userId,
      error: err instanceof Error ? err.message : "unknown",
    });
    throw new HttpError(
      502,
      "billing_error",
      "We couldn't cancel your subscription. Please try again or cancel via billing first.",
    );
  }
}
