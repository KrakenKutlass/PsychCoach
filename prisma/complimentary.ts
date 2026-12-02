/**
 * Operator-granted ("complimentary") Premium, driven by COMPLIMENTARY_PREMIUM_EMAILS.
 * Runs on every deploy from the seed. Grants Premium to listed accounts that exist, and revokes it
 * from complimentary accounts no longer listed. Paid Stripe subscriptions are never touched.
 */
import type { PrismaClient } from "@prisma/client";
import { COMPLIMENTARY_STATUS, parseEmailList } from "@psycoach/shared";

export async function syncComplimentaryPremium(prisma: PrismaClient, raw: string | undefined) {
  const emails = parseEmailList(raw);
  const users = emails.length
    ? await prisma.user.findMany({
        where: { email: { in: emails, mode: "insensitive" }, isAnonymous: false },
        include: { subscription: true },
      })
    : [];
  let granted = 0;
  for (const u of users) {
    const sub = u.subscription;
    const paid =
      !!sub?.providerSubscriptionId && ["active", "trialing", "past_due"].includes(sub.status);
    if (paid || (sub?.status === COMPLIMENTARY_STATUS && sub.plan === "premium")) continue;
    await prisma.subscription.upsert({
      where: { userId: u.id },
      create: {
        userId: u.id,
        plan: "premium",
        status: COMPLIMENTARY_STATUS,
        currentPeriodEnd: null,
      },
      update: {
        plan: "premium",
        status: COMPLIMENTARY_STATUS,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      },
    });
    granted++;
  }
  const revoked = await prisma.subscription.updateMany({
    where: {
      status: COMPLIMENTARY_STATUS,
      ...(users.length ? { userId: { notIn: users.map((u) => u.id) } } : {}),
    },
    data: { plan: "free", status: "inactive" },
  });
  const pending = emails.filter((e) => !users.some((u) => u.email.toLowerCase() === e));
  return { granted, revoked: revoked.count, pendingRegistration: pending.length };
}
