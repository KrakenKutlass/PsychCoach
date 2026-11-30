import type { Metadata } from "next";
import Link from "next/link";
import { LineChart } from "lucide-react";
import { INDICATOR_LABELS } from "@psycoach/shared";
import { AppShell } from "@/components/app/app-shell";
import { Card, EmptyState, LinkButton, Notice, PageHeader } from "@/components/ui";
import { ActivityChart } from "@/components/progress/activity-chart";
import { IndicatorBadge } from "@/components/session/report-view";
import { requirePageUser } from "@/server/auth-helpers";
import { getProgress } from "@/server/progress";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const user = await requirePageUser("/progress");
  const p = await getProgress(user.id);
  const assessed = p.dimensions.filter((d) => d.latest !== null);
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Progress" title="Your practice over time" description={p.disclaimer} />
      {p.totals.sessionsStarted === 0 ? (
        <EmptyState
          icon={<LineChart className="size-8" />}
          title="Nothing to show yet"
          action={<LinkButton href="/scenarios">Start a session</LinkButton>}
        >
          Complete a practice session and your activity and reflective indicators will appear here.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              ["Sessions started", p.totals.sessionsStarted],
              ["Sessions completed", p.totals.sessionsCompleted],
              ["Practice minutes", p.totals.practiceMinutes],
              ["Scenarios tried", p.totals.scenariosTried],
            ].map(([k, v]) => (
              <Card key={k as string} className="p-4 sm:p-5">
                <dt className="text-sm text-ink-500">{k}</dt>
                <dd className="mt-1 font-serif text-3xl font-semibold">{v}</dd>
              </Card>
            ))}
          </dl>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <ActivityChart weeks={p.weeklyActivity} />
            </Card>
            <Card>
              <h2 className="font-semibold">Areas to practise next</h2>
              {p.practiseNext.length === 0 ? (
                <p className="mt-2 text-sm text-ink-500">
                  Suggestions appear once you have feedback reports.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {p.practiseNext.map((x) => (
                    <li key={x.key} className="rounded-xl bg-sand-100/70 p-3">
                      <p className="text-sm font-medium">{x.label}</p>
                      <p className="text-xs text-ink-500">{x.reason}</p>
                      <Link
                        href={`/scenarios?objective=${x.key}`}
                        className="mt-1 inline-block text-xs font-medium text-lavender-600 hover:underline"
                      >
                        Find scenarios
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <Card>
            <h2 className="font-semibold">Reflective indicators by skill</h2>
            <p className="mt-1 text-sm text-ink-500">
              The most recent indicator from your feedback reports
              {p.trendsAvailable ? ", with history across sessions" : ""}. Indicators describe
              single transcripts, not your competence.
            </p>
            {!p.trendsAvailable && (
              <Notice tone="demo" className="mt-4">
                Trends across sessions are part of{" "}
                <Link href="/billing" className="font-medium underline">
                  Premium
                </Link>
                . You can see your latest indicator for each skill.
              </Notice>
            )}
            {assessed.length === 0 ? (
              <p className="mt-4 text-sm text-ink-500">No feedback reports yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-sand-200">
                {assessed.map((d) => (
                  <li
                    key={d.key}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium">{d.label}</p>
                      <p className="text-xs text-ink-500">
                        Evidence found in {d.assessedSessions} session
                        {d.assessedSessions === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.trendsAvailable && d.history.length > 1 && (
                        <ol className="flex gap-1" aria-label={`History for ${d.label}`}>
                          {d.history.slice(0, -1).map((h) => (
                            <li
                              key={h.sessionId}
                              title={`${formatDate(h.date)}: ${INDICATOR_LABELS[h.indicator]}`}
                              className="text-[10px] text-ink-500"
                            >
                              <Link
                                href={`/sessions/${h.sessionId}`}
                                className="rounded bg-sand-100 px-1.5 py-0.5 hover:bg-sand-200"
                              >
                                {INDICATOR_LABELS[h.indicator]}
                              </Link>
                            </li>
                          ))}
                        </ol>
                      )}
                      {d.latest && <IndicatorBadge indicator={d.latest} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}
