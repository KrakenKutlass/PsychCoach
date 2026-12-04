import type { Metadata } from "next";
import Link from "next/link";
import { ADMIN_USER_FILTERS, type AdminUserFilter } from "@psycoach/shared";
import { AdminShell } from "@/components/admin/admin-shell";
import { AccountBadges, PlanBadge } from "@/components/admin/badges";
import { Card, EmptyState, LinkButton, inputClass } from "@/components/ui";
import { requireAdminPage } from "@/server/admin/guard";
import { adminStats, listUsers } from "@/server/admin/service";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Users" };
export const dynamic = "force-dynamic";

const FILTER_LABELS: Record<AdminUserFilter, string> = {
  all: "All users",
  registered: "Registered",
  guests: "Guests",
  premium: "Premium",
  suspended: "Suspended",
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const filter = (ADMIN_USER_FILTERS as readonly string[]).includes(sp.filter ?? "")
    ? (sp.filter as AdminUserFilter)
    : "all";
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const [stats, list] = await Promise.all([adminStats(), listUsers({ q, filter, page })]);
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const href = (p: number) =>
    `/admin?${new URLSearchParams({ ...(q ? { q } : {}), filter, page: String(p) })}`;

  const tiles = [
    { label: "Registered users", value: stats.registered },
    { label: "Premium", value: stats.premium },
    { label: "Guests", value: stats.guests },
    { label: "Suspended", value: stats.suspended },
    { label: "Active sessions (30 min)", value: stats.activeSessions },
    { label: "Sessions this month", value: stats.sessionsThisMonth },
  ];

  return (
    <AdminShell>
      <h1 className="mb-6 font-serif text-3xl font-semibold">Users</h1>
      <dl className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Card key={t.label} className="!p-4">
            <dt className="text-xs text-ink-500">{t.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{t.value}</dd>
          </Card>
        ))}
      </dl>

      <form method="get" action="/admin" className="mb-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="q" className="sr-only">
          Search users
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Search by email, name or user id"
          className={inputClass}
        />
        <label htmlFor="filter" className="sr-only">
          Filter
        </label>
        <select id="filter" name="filter" defaultValue={filter} className={`${inputClass} sm:w-48`}>
          {ADMIN_USER_FILTERS.map((f) => (
            <option key={f} value={f}>
              {FILTER_LABELS[f]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-navy-900 px-5 text-sm font-medium text-white hover:bg-navy-700"
        >
          Search
        </button>
      </form>

      {list.users.length === 0 ? (
        <EmptyState title="No users found">Try a different search or filter.</EmptyState>
      ) : (
        <Card flush className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-sand-200 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  User
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Plan
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Subscription status
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Sessions
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Joined
                </th>
              </tr>
            </thead>
            <tbody>
              {list.users.map((u) => (
                <tr key={u.id} className="border-b border-sand-100 last:border-0 hover:bg-sand-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="font-medium text-navy-900 underline-offset-2 hover:underline"
                    >
                      {u.email ?? u.displayName}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-ink-500">
                      {u.email && <span>{u.displayName}</span>}
                      <AccountBadges isGuest={u.isGuest} suspended={u.suspended} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <PlanBadge plan={u.plan} source={u.planSource} />
                  </td>
                  <td className="px-4 py-3 text-ink-700">{u.subscriptionStatus ?? "None"}</td>
                  <td className="px-4 py-3 tabular-nums">{u.sessionCount}</td>
                  <td className="px-4 py-3 text-ink-700">{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
        <span>
          {list.total} {list.total === 1 ? "user" : "users"}, page {page} of {pages}
        </span>
        <div className="flex gap-2">
          {page > 1 && (
            <LinkButton variant="secondary" size="sm" href={href(page - 1)}>
              Previous
            </LinkButton>
          )}
          {page < pages && (
            <LinkButton variant="secondary" size="sm" href={href(page + 1)}>
              Next
            </LinkButton>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
