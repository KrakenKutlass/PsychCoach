import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { requirePageUser } from "@/server/auth-helpers";
import { listSessions } from "@/server/sessions/service";
import { STATUS_LABEL, formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Session history" };
export const dynamic = "force-dynamic";

const FEEDBACK_LABEL = {
  PENDING: "Preparing",
  RUNNING: "Preparing",
  COMPLETED: "Ready",
  FAILED: "Needs retry",
  SKIPPED: "Off for this scenario",
} as const;

export default async function SessionsPage() {
  const user = await requirePageUser("/sessions");
  const sessions = await listSessions(user.id, { limit: 100 });
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="History"
        title="Your practice sessions"
        description="Transcripts and feedback reports from your sessions. You can delete any session from its report page, or all of them in Settings."
      />
      {sessions.length === 0 ? (
        <EmptyState
          icon={<History className="size-8" />}
          title="No sessions yet"
          action={<LinkButton href="/scenarios">Choose a scenario</LinkButton>}
        >
          When you complete a practice session, its transcript and feedback will appear here.
        </EmptyState>
      ) : (
        <Card flush className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Practice session history</caption>
            <thead className="hidden bg-sand-100/70 text-xs uppercase tracking-wide text-ink-500 md:table-header-group">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Scenario
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Date
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Duration
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Mode
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-200">
              {sessions.map((s) => {
                const href = s.status === "ACTIVE" ? `/session/${s.id}` : `/sessions/${s.id}`;
                return (
                  <tr key={s.id} className="flex flex-col gap-1 px-5 py-4 md:table-row md:p-0">
                    <td className="md:px-5 md:py-4">
                      <Link href={href} className="font-medium hover:text-lavender-600">
                        {s.scenario.title}
                      </Link>
                    </td>
                    <td className="text-ink-500 md:px-5 md:py-4">{formatDateTime(s.startedAt)}</td>
                    <td className="text-ink-500 md:px-5 md:py-4">
                      <span className="md:hidden">Duration: </span>
                      {formatDuration(s.durationSeconds)}
                    </td>
                    <td className="text-ink-500 md:px-5 md:py-4">
                      {s.interactionMode === "VOICE" ? "Voice" : "Text"}
                    </td>
                    <td className="md:px-5 md:py-4">
                      <span className="flex flex-wrap gap-1.5">
                        <Badge tone={s.status === "COMPLETED" ? "teal" : "amber"}>
                          {STATUS_LABEL[s.status]}
                        </Badge>
                        {s.endReason === "CLIENT_LEFT" && (
                          <Badge tone="lavender">Client ended session</Badge>
                        )}
                        {s.assessmentStatus && (
                          <Badge tone="neutral">
                            Feedback: {FEEDBACK_LABEL[s.assessmentStatus]}
                          </Badge>
                        )}
                      </span>
                    </td>
                    <td className="md:px-5 md:py-4 md:text-right">
                      <Link
                        href={href}
                        className="inline-flex min-h-9 items-center text-sm font-medium text-lavender-600 hover:underline"
                      >
                        {s.status === "ACTIVE" ? "Continue" : "Transcript & report"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </AppShell>
  );
}
