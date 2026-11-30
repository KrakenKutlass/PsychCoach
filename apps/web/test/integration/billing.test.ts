import { describe, expect, it } from "vitest";
import Stripe from "stripe";
import { prisma } from "@/server/db";
import { handleStripeWebhook } from "@/server/billing/stripe";
import { getEntitlements } from "@/server/entitlements";
import * as webhookRoute from "@/app/api/billing/webhook/route";
import { createUser } from "./helpers";

const stripe = new Stripe("sk_test_dummy");
const SECRET = "whsec_test_secret";
const run = Date.now().toString(36);
const evt = (name: string) => `evt_${name}_${run}`;

function subscriptionEvent(
  id: string,
  type: string,
  userId: string,
  status: string,
  customer = `cus_${userId}`,
) {
  return {
    id,
    object: "event",
    type,
    data: {
      object: {
        id: `sub_${userId}`,
        object: "subscription",
        customer,
        status,
        cancel_at_period_end: false,
        metadata: { userId },
        items: { data: [{ current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] },
      },
    },
  };
}

const sign = (payload: string, secret = SECRET) =>
  stripe.webhooks.generateTestHeaderString({ payload, secret });

describe("Stripe webhooks", () => {
  it("rejects missing and invalid signatures", async () => {
    const payload = JSON.stringify(
      subscriptionEvent(evt("bad"), "customer.subscription.updated", "x", "active"),
    );
    await expect(handleStripeWebhook(payload, null)).rejects.toMatchObject({ status: 400 });
    await expect(handleStripeWebhook(payload, sign(payload, "whsec_wrong"))).rejects.toMatchObject({
      code: "invalid_signature",
    });
    const tampered = payload.replace("active", "trialing");
    await expect(handleStripeWebhook(tampered, sign(payload))).rejects.toMatchObject({
      code: "invalid_signature",
    });
  });

  it("returns 400 from the route for bad signatures", async () => {
    const res = await webhookRoute.POST(
      new Request("http://localhost:3000/api/billing/webhook", {
        method: "POST",
        body: "{}",
        headers: { "stripe-signature": "t=1,v1=nope" },
      }),
      undefined as never,
    );
    expect(res.status).toBe(400);
  });

  it("activates premium from a verified event and processes each event id only once", async () => {
    const u = await createUser("Billing");
    expect((await getEntitlements(u.id)).plan).toBe("free");

    const payload = JSON.stringify(
      subscriptionEvent(evt("sub_1"), "customer.subscription.created", u.id, "active"),
    );
    const first = await handleStripeWebhook(payload, sign(payload));
    expect(first.duplicate).toBe(false);
    expect((await getEntitlements(u.id)).plan).toBe("premium");

    // Replay of the same event (Stripe retries) is a no-op.
    await prisma.subscription.update({
      where: { userId: u.id },
      data: { status: "canceled", plan: "free" },
    });
    const replay = await handleStripeWebhook(payload, sign(payload));
    expect(replay.duplicate).toBe(true);
    expect((await getEntitlements(u.id)).plan).toBe("free");
    expect(await prisma.webhookEvent.count({ where: { id: evt("sub_1") } })).toBe(1);
  });

  it("downgrades on subscription deletion", async () => {
    const u = await createUser("Cancel");
    const created = JSON.stringify(
      subscriptionEvent(evt("c_1"), "customer.subscription.created", u.id, "active"),
    );
    await handleStripeWebhook(created, sign(created));
    const deleted = JSON.stringify(
      subscriptionEvent(evt("c_2"), "customer.subscription.deleted", u.id, "canceled"),
    );
    await handleStripeWebhook(deleted, sign(deleted));
    expect((await getEntitlements(u.id)).plan).toBe("free");
  });

  it("links the customer and syncs the subscription on checkout completion", async () => {
    const u = await createUser("Checkout");
    const event = {
      id: evt("checkout_1"),
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          object: "checkout.session",
          client_reference_id: u.id,
          customer: `cus_checkout_${run}`,
          subscription: `sub_checkout_${run}`,
        },
      },
    };
    const payload = JSON.stringify(event);
    const sub = subscriptionEvent("x", "x", u.id, "active", `cus_checkout_${run}`).data.object;
    await handleStripeWebhook(payload, sign(payload), {
      retrieveSubscription: async () =>
        ({ ...sub, id: `sub_checkout_${run}` }) as unknown as Stripe.Subscription,
    });
    const record = await prisma.subscription.findUniqueOrThrow({ where: { userId: u.id } });
    expect(record).toMatchObject({
      providerCustomerId: `cus_checkout_${run}`,
      providerSubscriptionId: `sub_checkout_${run}`,
      plan: "premium",
      status: "active",
    });
  });
});
