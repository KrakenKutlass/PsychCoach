"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ACCESS_TIER_LABELS, RUPTURE_TOLERANCE_LABELS } from "@psycoach/shared";
import { api, ApiClientError } from "@/lib/api-client";
import { Badge, Button, Card, Notice, inputClass } from "../ui";

type Tier = keyof typeof ACCESS_TIER_LABELS;
type Tolerance = keyof typeof RUPTURE_TOLERANCE_LABELS;

interface Settings {
  accessTier: Tier;
  visible: boolean;
  voiceEnabled: boolean;
  guidedEnabled: boolean;
  ruptureTolerance: Tolerance;
  feedbackEnabled: boolean;
}

export interface ScenarioRow {
  id: string;
  title: string;
  clientName: string;
  difficulty: string;
  version: number;
  publishable: boolean;
  sessionCount: number;
  settings: Settings;
  defaults: Settings;
  changed: Record<keyof Settings, boolean>;
}

const DEFAULT = "__default";
const onOff = (b: boolean) => (b ? "On" : "Off");

type Field = {
  key: keyof Settings;
  label: string;
  options: { value: string; label: string }[];
  describe: (v: Settings[keyof Settings]) => string;
};

const FIELDS: Field[] = [
  {
    key: "accessTier",
    label: "Availability",
    options: (Object.keys(ACCESS_TIER_LABELS) as Tier[]).map((v) => ({
      value: v,
      label: ACCESS_TIER_LABELS[v],
    })),
    describe: (v) => ACCESS_TIER_LABELS[v as Tier],
  },
  {
    key: "visible",
    label: "Visible to students",
    options: [
      { value: "true", label: "Visible" },
      { value: "false", label: "Hidden" },
    ],
    describe: (v) => (v ? "Visible" : "Hidden"),
  },
  {
    key: "voiceEnabled",
    label: "Live voice chat",
    options: [
      { value: "true", label: "On" },
      { value: "false", label: "Off" },
    ],
    describe: (v) => onOff(!!v),
  },
  {
    key: "guidedEnabled",
    label: "Guided practice",
    options: [
      { value: "true", label: "On" },
      { value: "false", label: "Off" },
    ],
    describe: (v) => onOff(!!v),
  },
  {
    key: "ruptureTolerance",
    label: "Walk-outs",
    options: (Object.keys(RUPTURE_TOLERANCE_LABELS) as Tolerance[]).map((v) => ({
      value: v,
      label: RUPTURE_TOLERANCE_LABELS[v],
    })),
    describe: (v) => RUPTURE_TOLERANCE_LABELS[v as Tolerance],
  },
  {
    key: "feedbackEnabled",
    label: "Feedback report",
    options: [
      { value: "true", label: "On" },
      { value: "false", label: "Off" },
    ],
    describe: (v) => onOff(!!v),
  },
];

function toFormValue(row: ScenarioRow, key: keyof Settings): string {
  return row.changed[key] ? String(row.settings[key]) : DEFAULT;
}

function fromFormValue(key: keyof Settings, v: string): string | boolean | null {
  if (v === DEFAULT) return null;
  if (key === "accessTier" || key === "ruptureTolerance") return v;
  return v === "true";
}

export function ScenarioSettingsCard({ row }: { row: ScenarioRow }) {
  const router = useRouter();
  const initial = Object.fromEntries(FIELDS.map((f) => [f.key, toFormValue(row, f.key)]));
  const [form, setForm] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "info" | "warning"; text: string } | null>(null);
  const dirty = FIELDS.filter((f) => form[f.key] !== initial[f.key]);

  async function save() {
    setBusy(true);
    setStatus(null);
    try {
      await api(`/api/admin/scenarios/${row.id}`, {
        method: "PATCH",
        json: Object.fromEntries(dirty.map((f) => [f.key, fromFormValue(f.key, form[f.key]!)])),
      });
      setStatus({
        tone: "info",
        text: "Saved. Changes apply immediately, including to sessions in progress.",
      });
      router.refresh();
    } catch (err) {
      setStatus({ tone: "warning", text: (err as ApiClientError).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{row.title}</h2>
          <p className="text-sm text-ink-500">
            {row.clientName}, {row.difficulty}, version {row.version}, {row.sessionCount}{" "}
            {row.sessionCount === 1 ? "session" : "sessions"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={row.settings.accessTier === "free" ? "teal" : "lavender"}>
            {row.settings.accessTier === "free" ? "Trial" : "Member"}
          </Badge>
          {!row.settings.visible && <Badge tone="rose">Hidden</Badge>}
        </div>
      </div>
      {!row.publishable && (
        <Notice tone="warning" className="mt-3">
          Contains sensitive content without a recorded professional review, so it cannot be shown
          to students. Other settings can still be prepared.
        </Notice>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => {
          const id = `${row.id}-${f.key}`;
          return (
            <div key={f.key} className="space-y-1">
              <label htmlFor={id} className="block text-sm font-medium">
                {f.label}
              </label>
              <select
                id={id}
                value={form[f.key]}
                disabled={f.key === "visible" && !row.publishable}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className={inputClass}
              >
                <option value={DEFAULT}>Default: {f.describe(row.defaults[f.key])}</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
      {status && (
        <Notice tone={status.tone} className="mt-3">
          {status.text}
        </Notice>
      )}
      <div className="mt-4 flex gap-2">
        <Button size="sm" onClick={save} loading={busy} disabled={dirty.length === 0}>
          Save changes
        </Button>
        {dirty.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setForm(initial)}>
            Discard
          </Button>
        )}
      </div>
    </Card>
  );
}

export function PlanVoiceCard({
  planVoice,
}: {
  planVoice: Record<"free" | "premium", { enabled: boolean; monthlyMinutes: number }>;
}) {
  const router = useRouter();
  const [free, setFree] = useState(planVoice.free.enabled);
  const [premium, setPremium] = useState(planVoice.premium.enabled);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "info" | "warning"; text: string } | null>(null);
  const dirty = free !== planVoice.free.enabled || premium !== planVoice.premium.enabled;

  const row = (
    label: string,
    plan: "free" | "premium",
    value: boolean,
    set: (v: boolean) => void,
  ) => (
    <label className="flex items-start gap-3 rounded-xl border border-sand-200 p-3">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => set(e.target.checked)}
        className="mt-1 size-4 accent-lavender-600"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-ink-500">
          {planVoice[plan].monthlyMinutes > 0
            ? `${planVoice[plan].monthlyMinutes} voice minutes a month when on`
            : "The monthly allowance is 0 minutes, so voice stays off until it is raised in the server settings"}
        </span>
      </span>
    </label>
  );

  return (
    <Card>
      <h2 className="font-semibold">Live voice chat by plan</h2>
      <p className="mt-1 text-sm text-ink-500">
        Switches voice on or off for everyone on a plan. A scenario offers voice only when both its
        own setting and the student&apos;s plan allow it.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {row("Trial (Free plan)", "free", free, setFree)}
        {row("Member (Premium)", "premium", premium, setPremium)}
      </div>
      {status && (
        <Notice tone={status.tone} className="mt-3">
          {status.text}
        </Notice>
      )}
      <Button
        size="sm"
        className="mt-4"
        disabled={!dirty}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setStatus(null);
          try {
            await api("/api/admin/plan-voice", { method: "PUT", json: { free, premium } });
            setStatus({ tone: "info", text: "Saved." });
            router.refresh();
          } catch (err) {
            setStatus({ tone: "warning", text: (err as ApiClientError).message });
          } finally {
            setBusy(false);
          }
        }}
      >
        Save
      </Button>
    </Card>
  );
}
