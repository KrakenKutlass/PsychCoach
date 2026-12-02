import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Card, ClientAvatar, Notice } from "@/components/ui";
import { ReportView } from "@/components/session/report-view";
import { ComfortTimeline } from "@/components/session/comfort-timeline";
import { ClientReply } from "@/components/session/client-reply";
import { DeleteSessionButton } from "@/components/session/delete-session-button";
import { requirePageUser } from "@/server/auth-helpers";
import { HttpError } from "@/server/http";
import { getSessionDetail } from "@/server/sessions/service";
import { getAssessmentForUser } from "@/server/assessment/service";
import { formatDateTime, formatDuration } from "@/lib/format";

export const metadata: Metadata = { title: "Session report" };
export const dynamic = "force-dynamic";

export default async function SessionReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser(`/sessions/${id}`);
  const session = await getSessionDetail(user.id, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  if (session.status === "ACTIVE") redirect(`/session/${id}`);
  const assessment = await getAssessmentForUser(user.id, id);

  return (
    <AppShell user={user}>
      <Link
        href="/sessions"
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft aria-hidden className="size-4" /> Session history
      </Link>
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ClientAvatar
            initials={session.client.avatar.initials}
            hue={session.client.avatar.hue}
            size="lg"
            label={`Abstract avatar for fictional client ${session.client.name}`}
          />
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight">
              {session.scenario.title}
            </h1>
            <p className="text-sm text-ink-500">
              {formatDateTime(session.startedAt)} · {formatDuration(session.durationSeconds)} ·{" "}
              {session.interactionMode === "VOICE" ? "Voice" : "Text"} · {session.messages.length}{" "}
              messages
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/scenarios/${session.scenario.slug}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 text-sm font-medium hover:bg-sand-100"
          >
            <RotateCcw aria-hidden className="size-4" /> Try this scenario again
          </Link>
          <DeleteSessionButton sessionId={session.id} />
        </div>
      </header>

      {session.endReason === "CLIENT_LEFT" && (
        <Notice className="mb-6" title={`${session.client.name} ended the session early`}>
          The working relationship became strained and {session.client.name} chose to leave. This
          happens in real practice too, and it&apos;s one of the most useful things to reflect on.
          The timeline and feedback below show where things shifted and what might have helped
          repair it.
        </Notice>
      )}
      {session.debrief && session.debrief.timeline.length > 1 && (
        <Card className="mb-8">
          <ComfortTimeline
            points={session.debrief.timeline}
            clientName={session.client.name}
            endedByClient={session.endReason === "CLIENT_LEFT"}
          />
        </Card>
      )}

      <div className="grid gap-8 xl:grid-cols-[1fr_420px]">
        <ReportView sessionId={session.id} initial={assessment} />
        <aside className="space-y-6">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Transcript</h2>
              {session.simulator.mock && <Badge tone="lavender">Demo simulator</Badge>}
            </div>
            {session.messages.length === 0 ? (
              <p className="text-sm text-ink-500">No messages were exchanged in this session.</p>
            ) : (
              <ol className="max-h-[70vh] space-y-3 overflow-y-auto pr-1 text-sm">
                {session.messages.map((m) => (
                  <li
                    key={m.id}
                    id={`msg-${m.id}`}
                    data-seq={m.sequenceNumber}
                    className={`rounded-xl px-3 py-2 transition ${m.speaker === "STUDENT" ? "bg-navy-900/5" : "bg-sand-100"}`}
                  >
                    <p className="mb-0.5 text-xs font-medium text-ink-500">
                      #{m.sequenceNumber} ·{" "}
                      {m.speaker === "STUDENT" ? "You" : `${session.client.name} (fictional)`}
                    </p>
                    {m.speaker === "CLIENT" ? (
                      <ClientReply text={m.content} />
                    ) : (
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
          {session.debrief && (
            <Card>
              <h2 className="font-semibold">Scenario debrief</h2>
              <p className="mt-1 text-xs text-ink-500">
                Fictional background, revealed now that the session has ended.
              </p>
              <p className="mt-3 text-sm text-ink-700">{session.debrief.hiddenBackground}</p>
              <h3 className="mt-4 text-sm font-semibold">Shared during the session</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-700">
                {session.debrief.disclosed.length ? (
                  session.debrief.disclosed.map((d) => <li key={d.topic}>{d.topic}</li>)
                ) : (
                  <li>Nothing beyond the opening.</li>
                )}
              </ul>
              <h3 className="mt-4 text-sm font-semibold">Not shared this time</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-700">
                {session.debrief.notDisclosed.map((d) => (
                  <li key={d.topic}>{d.topic}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-500">
                Disclosure in the simulation follows scenario rules; it isn&apos;t a prediction of
                how a real person would respond.
              </p>
            </Card>
          )}
        </aside>
      </div>
    </AppShell>
  );
}
