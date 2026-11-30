import Link from "next/link";
import { Clock, Lock } from "lucide-react";
import { APPROACH_LABELS, type ScenarioSummaryDTO } from "@psycoach/shared";
import { Badge, ClientAvatar } from "../ui";
import { DIFFICULTY_LABEL, DIFFICULTY_TONE } from "@/lib/format";

export function ScenarioCard({ s }: { s: ScenarioSummaryDTO }) {
  return (
    <Link
      href={`/scenarios/${s.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-lavender-400"
    >
      <div className="flex items-start justify-between gap-3">
        <ClientAvatar
          initials={s.clientProfile.avatar.initials}
          hue={s.clientProfile.avatar.hue}
          label={`Abstract avatar for fictional client ${s.clientProfile.name}`}
        />
        <div className="flex flex-wrap justify-end gap-1.5">
          <Badge tone={DIFFICULTY_TONE[s.difficulty]}>{DIFFICULTY_LABEL[s.difficulty]}</Badge>
          {s.locked && (
            <Badge tone="neutral">
              <Lock aria-hidden className="size-3" /> Premium
            </Badge>
          )}
        </div>
      </div>
      <h3 className="mt-4 font-serif text-lg font-semibold leading-snug group-hover:text-lavender-600">
        {s.title}
      </h3>
      <p className="text-xs text-ink-500">
        {s.clientProfile.name}, {s.clientProfile.age} · {s.clientProfile.pronouns} · fictional
      </p>
      <p className="mt-3 flex-1 text-sm text-ink-700">{s.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-3.5" /> ~{s.estimatedDurationMinutes} min
        </span>
        <span>{s.approaches.map((a) => APPROACH_LABELS[a]).join(", ")}</span>
        <span>{s.presentingIssue.label}</span>
      </div>
    </Link>
  );
}
