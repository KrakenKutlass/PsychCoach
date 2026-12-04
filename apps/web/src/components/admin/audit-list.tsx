import Link from "next/link";
import { ADMIN_ACTION_LABELS } from "@psycoach/shared";
import { formatDateTime } from "@/lib/format";

export interface AuditItem {
  id: string;
  action: string;
  targetUserId: string | null;
  targetLabel?: string | null;
  details: unknown;
  note: string | null;
  createdAt: string;
}

function describe(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  return Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(
      ([k, v]) =>
        `${k}: ${typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? v.slice(0, 10) : String(v)}`,
    )
    .join(", ");
}

function Change({ details }: { details: unknown }) {
  const d = (details ?? {}) as { before?: unknown; after?: unknown; scenario?: unknown };
  const before = describe(d.before);
  const after = describe(d.after);
  if (!before && !after) return null;
  return (
    <p className="text-xs text-ink-500">
      {typeof d.scenario === "string" && <span className="font-medium">{d.scenario}: </span>}
      {before && <span>{before}</span>}
      {before && after && <span aria-label="changed to"> → </span>}
      {after && <span>{after}</span>}
    </p>
  );
}

export function AuditList({ entries, showTarget }: { entries: AuditItem[]; showTarget?: boolean }) {
  if (entries.length === 0)
    return <p className="text-sm text-ink-500">No admin actions recorded.</p>;
  return (
    <ol className="divide-y divide-sand-100">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
          <time dateTime={e.createdAt} className="w-36 shrink-0 text-sm tabular-nums text-ink-500">
            {formatDateTime(e.createdAt)}
          </time>
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium">
              {ADMIN_ACTION_LABELS[e.action] ?? e.action}
              {showTarget && e.targetUserId && (
                <>
                  {" "}
                  {e.targetLabel ? (
                    <Link
                      href={`/admin/users/${e.targetUserId}`}
                      className="font-normal text-navy-900 underline"
                    >
                      {e.targetLabel}
                    </Link>
                  ) : (
                    <span className="font-normal text-ink-500">deleted user {e.targetUserId}</span>
                  )}
                </>
              )}
            </p>
            <Change details={e.details} />
            {e.note && <p className="text-sm text-ink-700">“{e.note}”</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
