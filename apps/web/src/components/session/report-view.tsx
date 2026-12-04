"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  Lightbulb,
  MessageSquareQuote,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import clsx from "clsx";
import {
  INDICATOR_DESCRIPTIONS,
  INDICATOR_LABELS,
  type AssessmentResponse,
  type DimensionAssessment,
  type Indicator,
} from "@psycoach/shared";
import { api, ApiClientError } from "@/lib/api-client";
import { Badge, Button, Card, Notice, Spinner } from "../ui";

const INDICATOR_TONE: Record<Indicator, "neutral" | "amber" | "blue" | "teal"> = {
  insufficient_evidence: "neutral",
  emerging: "amber",
  developing: "blue",
  consistent: "teal",
};
const INDICATOR_STEPS: Record<Indicator, number> = {
  insufficient_evidence: 0,
  emerging: 1,
  developing: 2,
  consistent: 3,
};

/** Text label + step pips: status is never conveyed by colour alone. */
export function IndicatorBadge({ indicator }: { indicator: Indicator }) {
  const steps = INDICATOR_STEPS[indicator];
  return (
    <Badge tone={INDICATOR_TONE[indicator]} title={INDICATOR_DESCRIPTIONS[indicator]}>
      <span aria-hidden className="mr-0.5 inline-flex gap-0.5">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={clsx(
              "inline-block size-1.5 rounded-full",
              i <= steps ? "bg-current" : "bg-current/25",
            )}
          />
        ))}
      </span>
      {INDICATOR_LABELS[indicator]}
    </Badge>
  );
}

function Dimension({ d, jumpTo }: { d: DimensionAssessment; jumpTo: (messageId: string) => void }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{d.label}</h3>
          {d.relevance === "focus" && (
            <p className="text-xs text-lavender-600">Focus area for this scenario</p>
          )}
        </div>
        <IndicatorBadge indicator={d.indicator} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
            <Eye aria-hidden className="size-4 text-ink-500" /> What was observed
          </h4>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-700">
            {d.observed.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-1 text-sm font-semibold">Interpretation (tentative)</h4>
          <p className="text-sm text-ink-700">{d.interpretation || "—"}</p>
          <p className="mt-2 text-xs text-ink-500">
            <span className="font-medium">Why this may matter:</span> {d.whyItMatters}
          </p>
        </div>
      </div>
      {d.evidence.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <MessageSquareQuote aria-hidden className="size-4 text-ink-500" /> Evidence from your
            transcript
          </h4>
          <ul className="space-y-2">
            {d.evidence.map((e, i) => (
              <li
                key={`${e.messageId}-${i}`}
                className={clsx(
                  "rounded-xl border-l-4 bg-sand-100/70 px-4 py-2.5 text-sm",
                  e.kind === "opportunity"
                    ? "border-amber-700/60"
                    : e.kind === "strength"
                      ? "border-teal-600"
                      : "border-sand-300",
                )}
              >
                <blockquote className="italic text-ink-900">“{e.quote}”</blockquote>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                  {e.kind !== "context" && (
                    <span className="font-medium">
                      {e.kind === "strength" ? "Strength" : "Opportunity"}
                    </span>
                  )}
                  {e.note && <span>· {e.note}</span>}
                  <button
                    onClick={() => jumpTo(e.messageId)}
                    className="min-h-8 text-lavender-600 underline"
                  >
                    View message #{e.sequenceNumber}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {d.strengths.length > 0 && (
          <div>
            <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
              <CheckCircle2 aria-hidden className="size-4 text-teal-600" /> Strengths
            </h4>
            <ul className="space-y-1 text-sm text-ink-700">
              {d.strengths.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {d.opportunities.length > 0 && (
          <div>
            <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
              <Lightbulb aria-hidden className="size-4 text-amber-700" /> Opportunities
            </h4>
            <ul className="space-y-1 text-sm text-ink-700">
              {d.opportunities.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {d.alternatives.length > 0 && (
          <div>
            <h4 className="mb-1 text-sm font-semibold">You might consider</h4>
            <ul className="space-y-1 text-sm text-ink-700">
              {d.alternatives.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="flex items-start gap-2 rounded-xl bg-lavender-100/60 px-4 py-2.5 text-sm">
        <Target aria-hidden className="mt-0.5 size-4 shrink-0 text-lavender-600" />
        <span>
          <span className="font-semibold">Practice objective:</span> {d.practiceObjective}
        </span>
      </p>
    </Card>
  );
}

export function ReportView({
  sessionId,
  initial,
}: {
  sessionId: string;
  initial: AssessmentResponse;
}) {
  const [data, setData] = useState(initial);
  const [retrying, setRetrying] = useState(false);
  const pending = data.status === "PENDING" || data.status === "RUNNING";

  useEffect(() => {
    if (!pending) return;
    let delay = 1500;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await api<AssessmentResponse>(`/api/sessions/${sessionId}/assessment`);
        if (cancelled) return;
        setData(next);
        if (next.status === "PENDING" || next.status === "RUNNING") {
          delay = Math.min(delay * 1.5, 8000);
          timer = setTimeout(poll, delay);
        }
      } catch {
        timer = setTimeout(poll, 5000);
      }
    };
    timer = setTimeout(poll, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pending, sessionId]);

  async function retry() {
    setRetrying(true);
    try {
      await api(`/api/sessions/${sessionId}/assess`, { method: "POST" });
      setData({ ...data, status: "PENDING", error: null });
    } catch (e) {
      setData({ ...data, error: (e as ApiClientError).message });
    }
    setRetrying(false);
  }

  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("ring-2", "ring-lavender-500");
    setTimeout(() => el?.classList.remove("ring-2", "ring-lavender-500"), 2000);
  };

  if (pending)
    return (
      <Card className="flex flex-col items-center py-12 text-center" aria-busy="true">
        <Sparkles aria-hidden className="mb-3 size-8 text-lavender-500" />
        <h2 className="font-semibold">Preparing your reflective feedback…</h2>
        <p className="mt-1 max-w-md text-sm text-ink-500">
          PsychCoach is reading your transcript and linking observations to specific messages. This
          usually takes a few seconds.
        </p>
        <div className="mt-4">
          <Spinner label="Generating feedback" />
        </div>
      </Card>
    );

  if (data.status === "SKIPPED")
    return (
      <Card>
        <Notice title="Feedback is switched off for this scenario">
          This scenario is set up for practice without a feedback report. Your transcript is below
          if you would like to reflect on it yourself.
        </Notice>
      </Card>
    );

  if (data.status === "FAILED" || !data.report)
    return (
      <Card className="space-y-4">
        <Notice tone="warning" title="Feedback couldn't be generated">
          {data.error ?? "Something went wrong while generating feedback."}
        </Notice>
        <Button onClick={retry} loading={retrying}>
          <RefreshCw aria-hidden className="size-4" /> Try again
        </Button>
      </Card>
    );

  const r = data.report;
  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-br from-white to-lavender-100/40">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-2xl font-semibold">Reflective feedback</h2>
          {r.generatedBy.mock && <Badge tone="lavender">Demo feedback · rule-based</Badge>}
          {!r.generatedBy.mock && <Badge tone="teal">AI-generated · quotes verified</Badge>}
          <Badge tone="neutral">Evidence: {r.evidenceSufficiency}</Badge>
        </div>
        <p className="mt-3 text-ink-700">{r.summary}</p>
        {r.highlights.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700">
            {r.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        {data.detail === "basic" && (
          <Notice tone="demo" className="mt-4" title="Basic feedback">
            Your plan includes focus areas with one example each.{" "}
            <Link href="/billing" className="font-medium underline">
              Premium
            </Link>{" "}
            adds every dimension, more evidence and alternative approaches.
          </Notice>
        )}
      </Card>

      <div className="space-y-4">
        {r.dimensions.map((d) => (
          <Dimension key={d.key} d={d} jumpTo={jumpTo} />
        ))}
      </div>

      {r.reflectiveQuestions.length > 0 && (
        <Card>
          <h2 className="font-semibold">Questions for your reflection</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-700">
            {r.reflectiveQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="bg-sand-100/60">
        <h2 className="text-sm font-semibold">About this feedback</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-500">
          {r.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ink-500">{r.disclaimer}</p>
      </Card>
    </div>
  );
}
