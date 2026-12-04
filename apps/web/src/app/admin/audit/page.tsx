import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuditList } from "@/components/admin/audit-list";
import { Card, LinkButton } from "@/components/ui";
import { requireAdminPage } from "@/server/admin/guard";
import { listAudit } from "@/server/admin/service";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireAdminPage();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const log = await listAudit(page);
  const pages = Math.max(1, Math.ceil(log.total / log.pageSize));
  return (
    <AdminShell>
      <h1 className="mb-2 font-serif text-3xl font-semibold">Audit log</h1>
      <p className="mb-6 text-sm text-ink-500">
        Every admin sign-in and change, newest first. Entries cannot be edited. Deleted users are
        shown by id only.
      </p>
      <Card>
        <AuditList entries={log.entries} showTarget />
      </Card>
      <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
        <span>
          Page {page} of {pages}
        </span>
        <div className="flex gap-2">
          {page > 1 && (
            <LinkButton variant="secondary" size="sm" href={`/admin/audit?page=${page - 1}`}>
              Previous
            </LinkButton>
          )}
          {page < pages && (
            <LinkButton variant="secondary" size="sm" href={`/admin/audit?page=${page + 1}`}>
              Next
            </LinkButton>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
