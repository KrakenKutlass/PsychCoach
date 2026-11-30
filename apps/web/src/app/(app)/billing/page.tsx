import type { Metadata } from "next";
import { PLAN_MARKETING } from "@psycoach/shared";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { BillingActions } from "@/components/settings/billing-actions";
import { requirePageUser } from "@/server/auth-helpers";
import { getUsageDTO } from "@/server/entitlements";
import { isStripeConfigured } from "@/server/env";
import { prisma } from "@/server/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Billing" };
export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const user = await requirePageUser("/billing");
  const { checkout } = await searchParams;
  const usage = await getUsageDTO(user.id);
  const sub = await prisma.subscription.findUnique({ where: { userId: user.id } });
  const m = PLAN_MARKETING[usage.plan];
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Billing" title="Plan and usage" />
      {checkout === "success" && (
        <Notice className="mb-6" title="Thanks — checkout complete">
          Your plan updates as soon as Stripe confirms the payment (usually within a few seconds).
          Refresh this page if it still shows Free.
        </Notice>
      )}
      {checkout === "cancelled" && (
        <Notice className="mb-6">Checkout was cancelled. You haven&apos;t been charged.</Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-2xl font-semibold">{m.name}</h2>
            {usage.subscription?.status && usage.plan === "premium" && (
              <Badge tone="teal">{usage.subscription.status}</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-500">{m.tagline}</p>
          {usage.subscription?.cancelAtPeriodEnd && usage.subscription.currentPeriodEnd && (
            <Notice className="mt-4" title="Cancellation scheduled">
              Premium remains active until {formatDate(usage.subscription.currentPeriodEnd)}, then
              your account returns to Free.
            </Notice>
          )}
          {usage.subscription?.status === "past_due" && (
            <Notice tone="warning" className="mt-4" title="Payment issue">
              Your last payment failed. Update your payment method to keep Premium.
            </Notice>
          )}
          {usage.plan === "premium" &&
            usage.subscription?.currentPeriodEnd &&
            !usage.subscription.cancelAtPeriodEnd && (
              <p className="mt-4 text-sm text-ink-700">
                Renews on {formatDate(usage.subscription.currentPeriodEnd)}.
              </p>
            )}
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-ink-700">
            {m.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <div className="mt-6">
            <BillingActions
              plan={usage.plan}
              configured={isStripeConfigured()}
              hasCustomer={!!sub?.providerCustomerId}
            />
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">This month&apos;s allowance</h2>
          <p className="text-xs text-ink-500">Since {formatDate(usage.periodStart)}</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt>Practice sessions</dt>
              <dd className="font-medium">
                {usage.used.sessions} used · {usage.remaining.sessions} left
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Voice minutes</dt>
              <dd className="font-medium">
                {Math.round(usage.used.voiceSeconds / 60)} used ·{" "}
                {Math.floor(usage.remaining.voiceSeconds / 60)} left
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Messages per session</dt>
              <dd className="font-medium">{usage.limits.maxStudentMessagesPerSession}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Scenario access</dt>
              <dd className="font-medium">
                {usage.limits.scenarioAccess === "all" ? "Full library" : "Introductory"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Feedback</dt>
              <dd className="font-medium">
                {usage.limits.reportDetail === "full" ? "Detailed" : "Basic"}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-ink-500">
            Deleting sessions doesn&apos;t restore allowance. Voice is never unlimited.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
