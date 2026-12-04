import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PLAN_SOURCE_LABELS } from "@psycoach/shared";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuditList } from "@/components/admin/audit-list";
import { AccountBadges, PlanBadge } from "@/components/admin/badges";
import { UserActions } from "@/components/admin/user-actions";
import { Card, Notice } from "@/components/ui";
import { requireAdminPage } from "@/server/admin/guard";
import { getUserDetail } from "@/server/admin/service";
import { HttpError } from "@/server/http";
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "User" };
export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-sand-100 py-2 text-sm last:border-0">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const user = await getUserDetail(id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const sub = user.subscription;

  return (
    <AdminShell>
      <Link href="/admin" className="text-sm text-ink-500 hover:text-ink-900">
        ← All users
      </Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-2">
        <h1 className="font-serif text-3xl font-semibold break-all">
          {user.email ?? user.displayName}
        </h1>
        <AccountBadges isGuest={user.isGuest} suspended={user.suspended} />
      </div>

      {user.suspended && (
        <Notice
          tone="warning"
          className="mb-6"
          title={`Suspended ${user.suspendedAt ? formatDateTime(user.suspendedAt) : ""}`}
        >
          {user.suspendedReason ?? "No reason recorded."}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-6">
          <Card>
            <h2 className="mb-2 font-semibold">Account</h2>
            <dl>
              <Row label="Display name">{user.displayName}</Row>
              <Row label="User id">
                <code className="text-xs">{user.id}</code>
              </Row>
              <Row label="Joined">{formatDate(user.createdAt)}</Row>
              <Row label="Last practice">
                {user.lastActiveAt ? formatDateTime(user.lastActiveAt) : "Never"}
              </Row>
              <Row label="Practice sessions">{user.sessionCount}</Row>
              <Row label="Signs in with">
                {user.isGuest ? "Guest link" : user.hasPassword ? "Password" : "Other"}
              </Row>
            </dl>
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Plan and subscription</h2>
            <dl>
              <Row label="Effective plan">
                <PlanBadge plan={user.plan} source={user.planSource} />
              </Row>
              <Row label="Decided by">{PLAN_SOURCE_LABELS[user.planSource]}</Row>
              {user.override && (
                <Row label="Admin override">
                  {user.override.plan === "premium" ? "Premium" : "Free"}
                  {user.override.expiresAt
                    ? `, ${user.override.expired ? "expired" : "until"} ${formatDate(user.override.expiresAt)}`
                    : ", no expiry"}
                </Row>
              )}
              <Row label="Subscription record">
                {sub ? `${sub.plan}, ${sub.status}${sub.stripeManaged ? " (Stripe)" : ""}` : "None"}
              </Row>
              {sub?.currentPeriodEnd && (
                <Row label={sub.cancelAtPeriodEnd ? "Ends" : "Renews"}>
                  {formatDate(sub.currentPeriodEnd)}
                </Row>
              )}
            </dl>
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Usage this month</h2>
            <dl>
              <Row label="Practice sessions">
                {user.usage.sessionsUsed} of {user.usage.sessionsLimit}
              </Row>
              <Row label="Voice minutes">
                {user.usage.voiceMinutesUsed} of {user.usage.voiceMinutesLimit}
              </Row>
              <Row label="Period started">{formatDate(user.usage.periodStart)}</Row>
            </dl>
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold">Admin history</h2>
            <AuditList entries={user.audit} />
          </Card>
        </div>

        <UserActions user={user} />
      </div>
    </AdminShell>
  );
}
