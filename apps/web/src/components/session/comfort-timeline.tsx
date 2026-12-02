"use client";

import { useState } from "react";
import { STANCE_WORDS, type TimelinePointDTO } from "@psycoach/shared";

const COMFORT = "#00897b"; // validated pair (light surface): see docs/architecture.md
const FRUSTRATION = "#6f62bd";
const W = 640;
const H = 220;
const PAD = { l: 44, r: 92, t: 16, b: 34 };

/**
 * Post-session comfort timeline: how the fictional client's trust ("comfort") and frustration
 * moved after each student message. Qualitative axis (Low/High) — these are simulation
 * variables, not measurements. Hover/focus a turn for details; a table view is provided.
 */
export function ComfortTimeline({
  points,
  clientName,
  endedByClient,
}: {
  points: TimelinePointDTO[];
  clientName: string;
  endedByClient: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  /** Scrolls the transcript to the message (items carry data-seq) and highlights it briefly. */
  const onJump = (seq: number) => {
    const el = document.querySelector<HTMLElement>(`[data-seq="${seq}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("ring-2", "ring-lavender-500");
    setTimeout(() => el?.classList.remove("ring-2", "ring-lavender-500"), 2000);
  };
  if (points.length < 2) return null;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * iw;
  const y = (v: number) => PAD.t + (1 - v) * ih;
  const path = (key: "trust" | "frustration") =>
    points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(" ");
  const last = points[points.length - 1]!;
  const strainStart = points.findIndex((p) => p.stance !== "settled");
  const colW = iw / Math.max(1, points.length - 1);
  const label = (p: TimelinePointDTO) =>
    `Message #${p.sequenceNumber ?? "?"}: ${clientName} ${p.stance === "settled" ? "settled" : STANCE_WORDS[p.stance]}${p.repaired ? " · after a repair attempt" : ""}`;

  return (
    <figure>
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">How {clientName} responded over the session</span>
        <span className="flex items-center gap-4 text-xs text-ink-700" aria-hidden>
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="8">
              <line x1="0" y1="4" x2="22" y2="4" stroke={COMFORT} strokeWidth="2" />
            </svg>
            Comfort
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="8">
              <line
                x1="0"
                y1="4"
                x2="22"
                y2="4"
                stroke={FRUSTRATION}
                strokeWidth="2"
                strokeDasharray="5 3"
              />
            </svg>
            Frustration
          </span>
        </span>
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label={`Comfort and frustration across ${points.length} turns${endedByClient ? `, ending with ${clientName} leaving` : ""}. A table view follows.`}
        >
          {[0, 0.5, 1].map((v) => (
            <line key={v} x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#ebe4d8" />
          ))}
          <text x={PAD.l - 8} y={y(1) + 4} textAnchor="end" fontSize="11" fill="#5d6678">
            High
          </text>
          <text x={PAD.l - 8} y={y(0) + 4} textAnchor="end" fontSize="11" fill="#5d6678">
            Low
          </text>
          <text x={PAD.l + iw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#5d6678">
            Your messages →
          </text>
          {strainStart > 0 && (
            <g>
              <line
                x1={x(strainStart)}
                x2={x(strainStart)}
                y1={PAD.t}
                y2={PAD.t + ih}
                stroke="#ddd3c3"
                strokeDasharray="2 3"
              />
              <text x={x(strainStart) + 4} y={PAD.t + 10} fontSize="10" fill="#5d6678">
                strain begins
              </text>
            </g>
          )}
          <path
            d={path("trust")}
            fill="none"
            stroke={COMFORT}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d={path("frustration")}
            fill="none"
            stroke={FRUSTRATION}
            strokeWidth="2"
            strokeDasharray="6 4"
            strokeLinejoin="round"
          />
          {points.map((p, i) =>
            p.repaired ? (
              <circle
                key={`r${i}`}
                cx={x(i)}
                cy={y(p.frustration)}
                r="5"
                fill="#fff"
                stroke={COMFORT}
                strokeWidth="2"
              />
            ) : null,
          )}
          {endedByClient && (
            <g>
              <circle
                cx={x(points.length - 1)}
                cy={y(last.frustration)}
                r="5"
                fill={FRUSTRATION}
                stroke="#fff"
                strokeWidth="2"
              />
            </g>
          )}
          {/* Direct labels at the line ends (text uses ink colours; the line beside it carries identity) */}
          <text x={W - PAD.r + 8} y={y(last.trust) + 4} fontSize="11" fill="#3b4458">
            Comfort
          </text>
          <text
            x={W - PAD.r + 8}
            y={y(last.frustration) + (Math.abs(last.trust - last.frustration) < 0.08 ? 16 : 4)}
            fontSize="11"
            fill="#3b4458"
          >
            {endedByClient ? "Left" : "Frustration"}
          </text>
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.t}
              y2={PAD.t + ih}
              stroke="#8b95ab"
              strokeWidth="1"
            />
          )}
          {points.map((p, i) => (
            <rect
              key={`h${i}`}
              x={x(i) - colW / 2}
              y={PAD.t}
              width={colW}
              height={ih}
              fill="transparent"
              tabIndex={0}
              aria-label={label(p)}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => p.sequenceNumber && onJump(p.sequenceNumber)}
              onKeyDown={(e) => e.key === "Enter" && p.sequenceNumber && onJump(p.sequenceNumber)}
              style={{ cursor: "pointer", outline: "none" }}
            />
          ))}
        </svg>
        {active !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs text-white shadow-soft"
            style={{ left: `${(x(active) / W) * 100}%`, transform: "translateX(-50%)" }}
          >
            {label(points[active]!)}
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-500">
        Simulation variables, not measurements. Hollow circles mark repair attempts. Click a point
        to see the message.
      </p>
      <details className="mt-2 text-sm">
        <summary className="min-h-9 cursor-pointer text-lavender-600">Show as table</summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead className="text-ink-500">
            <tr>
              <th scope="col" className="py-1">
                Your message
              </th>
              <th scope="col">{clientName} seemed</th>
              <th scope="col">Repair attempt</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.turn} className="border-t border-sand-200">
                <td className="py-1">#{p.sequenceNumber ?? p.turn}</td>
                <td>{p.stance === "settled" ? "settled" : STANCE_WORDS[p.stance]}</td>
                <td>{p.repaired ? "Yes" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
