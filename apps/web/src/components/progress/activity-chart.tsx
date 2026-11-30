"use client";

import { useState } from "react";

interface Week {
  weekStart: string;
  sessions: number;
  minutes: number;
}

const label = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Single-series bar chart: sessions per week. Hover/focus shows a tooltip; a table view is provided. */
export function ActivityChart({ weeks }: { weeks: Week[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...weeks.map((w) => w.sessions));
  const ticks =
    max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max];
  const H = 160;
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold">
        Sessions per week (last 8 weeks)
      </figcaption>
      <div className="relative flex gap-2" style={{ height: H + 28 }}>
        <div
          className="relative w-6 shrink-0 text-right text-[11px] text-ink-500"
          aria-hidden
          style={{ height: H }}
        >
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: H - (t / max) * H }}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map((t) => (
            <div
              key={t}
              aria-hidden
              className="absolute inset-x-0 border-t border-sand-200"
              style={{ top: H - (t / max) * H }}
            />
          ))}
          <ul
            className="absolute inset-x-0 top-0 flex items-end gap-[2px]"
            style={{ height: H }}
            aria-hidden
          >
            {weeks.map((w, i) => (
              <li
                key={w.weekStart}
                className="relative flex h-full flex-1 cursor-default items-end justify-center"
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
              >
                <div
                  className={`w-full max-w-10 rounded-t-[4px] ${active === null || active === i ? "bg-lavender-600" : "bg-lavender-400"}`}
                  style={{ height: w.sessions ? Math.max(4, (w.sessions / max) * H) : 0 }}
                />
                {active === i && (
                  <div className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs text-white shadow-soft">
                    Week of {label(w.weekStart)}: {w.sessions} session{w.sessions === 1 ? "" : "s"}{" "}
                    · {w.minutes} min
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div
            className="absolute inset-x-0 flex gap-[2px] text-[11px] text-ink-500"
            style={{ top: H + 8 }}
            aria-hidden
          >
            {weeks.map((w, i) => (
              <span key={w.weekStart} className="flex-1 text-center">
                {i % 2 === 0 ? label(w.weekStart) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="min-h-9 cursor-pointer text-lavender-600">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-xs text-ink-500">
            <tr>
              <th scope="col" className="py-1">
                Week of
              </th>
              <th scope="col">Sessions</th>
              <th scope="col">Minutes</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.weekStart} className="border-t border-sand-200">
                <td className="py-1">{label(w.weekStart)}</td>
                <td>{w.sessions}</td>
                <td>{w.minutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
