import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Clock, Target } from "lucide-react";
import { APPROACH_LABELS, DIMENSION_LABELS } from "@psycoach/shared";
import { AppShell } from "@/components/app/app-shell";
import { Badge, Card, ClientAvatar } from "@/components/ui";
import { StartSessionPanel } from "@/components/scenarios/start-session";
import { requirePageUser } from "@/server/auth-helpers";
import { getEntitlements } from "@/server/entitlements";
import { getPublishedScenario, toDetailDTO } from "@/server/scenarios";
import { DIFFICULTY_LABEL, DIFFICULTY_TONE } from "@/lib/format";
import { notFound } from "next/navigation";
import { HttpError } from "@/server/http";

export const metadata: Metadata = { title: "Scenario" };
export const dynamic = "force-dynamic";

export default async function ScenarioDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser(`/scenarios/${id}`);
  const ent = await getEntitlements(user.id);
  const loaded = await getPublishedScenario(id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const s = toDetailDTO(loaded, ent.limits);
  const p = s.clientProfile;
  return (
    <AppShell user={user}>
      <Link
        href="/scenarios"
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft aria-hidden className="size-4" /> All scenarios
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div className="flex items-start gap-5">
            <ClientAvatar
              initials={p.avatar.initials}
              hue={p.avatar.hue}
              size="lg"
              label={`Abstract avatar for fictional client ${p.name}`}
            />
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={DIFFICULTY_TONE[s.difficulty]}>{DIFFICULTY_LABEL[s.difficulty]}</Badge>
                {s.approaches.map((a) => (
                  <Badge key={a} tone="neutral">
                    {APPROACH_LABELS[a]}
                  </Badge>
                ))}
                <Badge tone="neutral">
                  <Clock aria-hidden className="size-3" /> ~{s.estimatedDurationMinutes} min
                </Badge>
              </div>
              <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                {s.title}
              </h1>
              <p className="mt-2 text-ink-500">{s.summary}</p>
            </div>
          </div>

          <Card>
            <h2 className="font-semibold">Briefing</h2>
            <p className="mt-2 leading-relaxed text-ink-700">{s.briefing}</p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Fictional client profile</h2>
              <Badge tone="lavender">Fictional</Badge>
            </div>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-ink-500">Name, age</dt>
                <dd className="font-medium">
                  {p.name}, {p.age} ({p.pronouns})
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">Occupation</dt>
                <dd className="font-medium">{p.occupation}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-ink-500">Background</dt>
                <dd>{p.background}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Communication style</dt>
                <dd className="font-medium capitalize">{p.communicationStyle}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Presenting issue</dt>
                <dd className="font-medium">{s.presentingIssue.label}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-ink-500">
              This is a fictional character. Personality and presentation are not determined by age,
              gender or background.
            </p>
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 font-semibold">
              <Target aria-hidden className="size-4 text-lavender-600" /> Learning objectives
            </h2>
            <ul className="mt-4 space-y-3">
              {s.learningObjectives.map((o) => (
                <li key={o.id} className="rounded-xl bg-sand-100/70 p-4">
                  <p className="font-medium">{o.label}</p>
                  <p className="text-sm text-ink-700">{o.description}</p>
                  <p className="mt-1 text-xs text-ink-500">
                    Feedback dimension: {DIMENSION_LABELS[o.dimension]}
                  </p>
                </li>
              ))}
            </ul>
            {s.contentNotes.length > 0 && (
              <p className="mt-4 text-xs text-ink-500">Content: {s.contentNotes.join("; ")}.</p>
            )}
          </Card>
        </div>
        <aside>
          <Card className="lg:sticky lg:top-8">
            <h2 className="mb-4 font-semibold">Start a practice session</h2>
            <StartSessionPanel
              scenarioId={s.id}
              locked={s.locked}
              voiceIncluded={ent.limits.monthlyVoiceMinutes > 0}
              voiceEnabled={s.voiceEnabled}
            />
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
