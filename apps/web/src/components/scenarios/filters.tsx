"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  AGE_BANDS,
  APPROACH_LABELS,
  ASSESSMENT_DIMENSION_KEYS,
  COMMUNICATION_STYLES,
  DIFFICULTIES,
  DIMENSION_LABELS,
  THERAPEUTIC_APPROACHES,
} from "@psycoach/shared";
import { DIFFICULTY_LABEL } from "@/lib/format";

const selectClass =
  "min-h-11 w-full rounded-xl border border-sand-300 bg-white px-3 text-sm focus:border-lavender-500 focus:outline-none";

export function ScenarioFilters({ issues }: { issues: string[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/scenarios${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const filters: { key: string; label: string; options: [string, string][] }[] = [
    {
      key: "approach",
      label: "Approach",
      options: THERAPEUTIC_APPROACHES.map((a) => [a, APPROACH_LABELS[a]]),
    },
    {
      key: "difficulty",
      label: "Difficulty",
      options: DIFFICULTIES.map((d) => [d, DIFFICULTY_LABEL[d]]),
    },
    { key: "issue", label: "Presenting issue", options: issues.map((i) => [i, i]) },
    { key: "ageBand", label: "Client age band", options: AGE_BANDS.map((a) => [a, a]) },
    {
      key: "communicationStyle",
      label: "Communication style",
      options: COMMUNICATION_STYLES.map((c) => [c, c]),
    },
    {
      key: "objective",
      label: "Learning objective",
      options: ASSESSMENT_DIMENSION_KEYS.map((k) => [k, DIMENSION_LABELS[k]]),
    },
  ];
  const active = filters.some((f) => params.get(f.key)) || params.get("q");
  return (
    <form
      role="search"
      aria-label="Filter scenarios"
      className="mb-8 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="sm:col-span-2 lg:col-span-4 xl:col-span-1">
          <label htmlFor="q" className="mb-1 block text-xs font-medium text-ink-500">
            Search
          </label>
          <input
            id="q"
            defaultValue={params.get("q") ?? ""}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Title or topic"
            className={selectClass}
          />
        </div>
        {filters.map((f) => (
          <div key={f.key}>
            <label htmlFor={`f-${f.key}`} className="mb-1 block text-xs font-medium text-ink-500">
              {f.label}
            </label>
            <select
              id={`f-${f.key}`}
              value={params.get(f.key) ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
              className={selectClass}
            >
              <option value="">Any</option>
              {f.options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {active && (
        <button
          type="button"
          onClick={() => router.replace("/scenarios")}
          className="mt-3 min-h-9 text-sm text-lavender-600 hover:underline"
        >
          Clear filters
        </button>
      )}
    </form>
  );
}
