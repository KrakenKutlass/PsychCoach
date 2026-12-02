import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageCircle, PlayCircle, Sparkles } from "lucide-react";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { ScenarioCard } from "@/components/scenarios/scenario-card";
import { requirePageUser } from "@/server/auth-helpers";
import { getEntitlements, getUsageDTO } from "@/server/entitlements";
import { listScenarioDTOs } from "@/server/scenarios";
import { listSessions } from "@/server/sessions/service";
import { getProgress } from "@/server/progress";
import { STATUS_LABEL, formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePageUser("/dashboard");
  const ent = await getEntitlements(user.id);
  const [usage, sessions, scenarios, progress] = await Promise.all([
    getUsageDTO(user.id),
    listSessions(user.id, { limit: 5 }),
    listScenarioDTOs({}, ent.limits),
    getProgress(user.id),
  ]);
  const active = sessions.find((s) => s.status === "ACTIVE");
  const tried = new Set(sessions.map((s) => s.scenario.id));
  const recommended = [...scenarios]
    .sort(
      (a, b) =>
        Number(a.locked) - Number(b.locked) || Number(tried.has(a.id)) - Number(tried.has(b.id)),
    )
    .slice(0, 3);
  const isNew = progress.totals.sessionsStarted === 0;
  const firstName = user.displayName.split(" ")[0] || "there";

  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome${isNew ? "" : " back"}, ${firstName}`}
        description="Practise therapeutic conversations with fictional clients, then reflect on evidence-linked feedback."
        actions={
          <LinkButton href="/scenarios">
            Browse scenarios <ArrowRight aria-hidden className="size-4" />
          </LinkButton>
        }
      />

      {isNew && (
        <Card className="mb-8 border-lavender-100 bg-gradient-to-br from-lavender-100/70 to-white">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="flex items-center gap-2 font-semibold">
                <Sparkles aria-hidden className="size-4 text-lavender-600" /> Your first session
              </h2>
              <p className="mt-1 text-sm text-ink-700">
                Pick a scenario, read the fictional client&apos;s briefing, and hold a 10–20 minute
                conversation. When you end the session, PsychCoach generates reflective feedback
                from your transcript. {TRAINING_DISCLAIMER}
              </p>
            </div>
            <LinkButton href={`/scenarios/${recommended[0]?.slug ?? ""}`} variant="accent">
              Start with {recommended[0]?.title ?? "a scenario"}
            </LinkButton>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {active && (
            <Card className="border-teal-100">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <Badge tone="teal">In progress</Badge>
                  <h2 className="mt-2 font-semibold">{active.scenario.title}</h2>
                  <p className="text-sm text-ink-500">
                    Last activity {formatDateTime(active.lastActivityAt)} · {active.messageCount}{" "}
                    messages
                  </p>
                </div>
                <LinkButton href={`/session/${active.id}`}>
                  <PlayCircle aria-hidden className="size-4" /> Continue session
                </LinkButton>
              </div>
            </Card>
          )}

          <section aria-labelledby="recommended">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="recommended" className="text-lg font-semibold">
                Recommended scenarios
              </h2>
              <Link href="/scenarios" className="text-sm text-lavender-600 hover:underline">
                View all
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {recommended.map((s) => (
                <ScenarioCard key={s.id} s={s} />
              ))}
            </div>
          </section>

          <section aria-labelledby="recent">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="recent" className="text-lg font-semibold">
                Recent sessions
              </h2>
              {sessions.length > 0 && (
                <Link href="/sessions" className="text-sm text-lavender-600 hover:underline">
                  All history
                </Link>
              )}
            </div>
            {sessions.length === 0 ? (
              <EmptyState icon={<MessageCircle className="size-8" />} title="No sessions yet">
                Your practice sessions and feedback reports will appear here.
              </EmptyState>
            ) : (
              <Card flush>
                <ul className="divide-y divide-sand-200">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={s.status === "ACTIVE" ? `/session/${s.id}` : `/sessions/${s.id}`}
                        className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-sand-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.scenario.title}</p>
                          <p className="text-xs text-ink-500">
                            {formatDateTime(s.startedAt)} · {formatDuration(s.durationSeconds)} ·{" "}
                            {s.interactionMode === "VOICE" ? "Voice" : "Text"}
                          </p>
                        </div>
                        <Badge tone={s.status === "COMPLETED" ? "teal" : "amber"}>
                          {STATUS_LABEL[s.status]}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold">Your plan</h2>
            <p className="mt-1 text-sm text-ink-500">
              {usage.planName}
              {usage.plan === "free" ? " — introductory access" : ""}
            </p>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <div className="flex justify-between">
                  <dt>Sessions this month</dt>
                  <dd className="font-medium">
                    {usage.used.sessions} of {usage.limits.monthlySessions}
                  </dd>
                </div>
                <div
                  className="mt-1.5 h-2 rounded-full bg-sand-100"
                  role="progressbar"
                  aria-label="Sessions used this month"
                  aria-valuemin={0}
                  aria-valuemax={usage.limits.monthlySessions}
                  aria-valuenow={usage.used.sessions}
                >
                  <div
                    className="h-2 rounded-full bg-lavender-500"
                    style={{
                      width: `${Math.min(100, (usage.used.sessions / Math.max(1, usage.limits.monthlySessions)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="flex justify-between">
                <dt>Voice minutes left</dt>
                <dd className="font-medium">{Math.floor(usage.remaining.voiceSeconds / 60)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Feedback detail</dt>
                <dd className="font-medium">
                  {usage.limits.reportDetail === "full" ? "Detailed" : "Basic"}
                </dd>
              </div>
            </dl>
            {usage.plan === "free" && (
              <LinkButton href="/billing" variant="secondary" size="sm" className="mt-5 w-full">
                Explore Premium
              </LinkButton>
            )}
          </Card>

          <Card>
            <h2 className="font-semibold">Practice activity</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-ink-500">Completed</dt>
                <dd className="font-serif text-2xl font-semibold">
                  {progress.totals.sessionsCompleted}
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">Minutes</dt>
                <dd className="font-serif text-2xl font-semibold">
                  {progress.totals.practiceMinutes}
                </dd>
              </div>
            </dl>
            <h3 className="mt-5 text-sm font-semibold">Areas to practise next</h3>
            {progress.practiseNext.length === 0 ? (
              <p className="mt-1 text-sm text-ink-500">
                Complete a session to see suggestions based on your feedback.
              </p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {progress.practiseNext.map((p) => (
                  <li key={p.key} className="rounded-lg bg-sand-100 px-3 py-2">
                    {p.label}
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/progress"
              className="mt-4 inline-block text-sm text-lavender-600 hover:underline"
            >
              View progress
            </Link>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
