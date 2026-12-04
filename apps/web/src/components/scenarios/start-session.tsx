"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Keyboard, Mic } from "lucide-react";
import clsx from "clsx";
import { NO_REAL_CLIENT_DATA_NOTICE, TRAINING_DISCLAIMER } from "@psycoach/shared";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, LinkButton, Notice } from "../ui";

export function StartSessionPanel({
  scenarioId,
  locked,
  voiceIncluded,
  voiceEnabled = true,
}: {
  scenarioId: string;
  locked: boolean;
  /** The user's plan includes voice minutes. */
  voiceIncluded: boolean;
  /** Voice is switched on for this scenario (admin setting). */
  voiceEnabled?: boolean;
}) {
  const router = useRouter();
  const [ack, setAck] = useState(false);
  const [mode, setMode] = useState<"TEXT" | "VOICE">("TEXT");
  const [error, setError] = useState<{ message: string; upgrade?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  if (locked) {
    return (
      <div className="space-y-4">
        <Notice title="Premium scenario">This scenario is included in PsychCoach Premium.</Notice>
        <LinkButton href="/billing" variant="accent" className="w-full">
          See Premium
        </LinkButton>
      </div>
    );
  }

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ session: { id: string } }>("/api/sessions", {
        method: "POST",
        json: { scenarioId, interactionMode: mode, acknowledgedTrainingNotice: true },
      });
      router.push(`/session/${res.session.id}`);
    } catch (e) {
      const err = e as ApiClientError;
      setError({ message: err.message, upgrade: err.status === 402 });
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">How would you like to practise?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {
                id: "TEXT",
                label: "Text",
                icon: Keyboard,
                disabled: false,
                hint: "Always available",
              },
              {
                id: "VOICE",
                label: "Voice",
                icon: Mic,
                disabled: !voiceIncluded || !voiceEnabled,
                hint: !voiceEnabled
                  ? "Not available for this scenario"
                  : voiceIncluded
                    ? "Uses your microphone"
                    : "Premium",
              },
            ] as const
          ).map((o) => (
            <label
              key={o.id}
              className={clsx(
                "flex min-h-16 cursor-pointer flex-col items-start gap-1 rounded-xl border p-3 text-sm",
                mode === o.id
                  ? "border-lavender-500 bg-lavender-100/50"
                  : "border-sand-300 bg-white",
                o.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type="radio"
                name="mode"
                value={o.id}
                checked={mode === o.id}
                disabled={o.disabled}
                onChange={() => setMode(o.id)}
                className="sr-only"
              />
              <span className="flex items-center gap-2 font-medium">
                <o.icon aria-hidden className="size-4" /> {o.label}
              </span>
              <span className="text-xs text-ink-500">{o.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="rounded-xl border border-sand-200 bg-sand-100/60 p-4 text-sm">
        <p className="font-semibold">Before you begin</p>
        <p className="mt-1 text-ink-700">{TRAINING_DISCLAIMER}</p>
        <p className="mt-2 text-ink-700">{NO_REAL_CLIENT_DATA_NOTICE}</p>
        <label className="mt-3 flex gap-3 font-medium">
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-lavender-600"
          />
          I understand this is a training simulation with a fictional client.
        </label>
      </div>
      {error && (
        <Notice tone="warning">
          {error.message}{" "}
          {error.upgrade && (
            <a href="/billing" className="font-medium underline">
              View plans
            </a>
          )}
        </Notice>
      )}
      <Button onClick={start} disabled={!ack} loading={loading} className="w-full" size="lg">
        Start session
      </Button>
    </div>
  );
}
