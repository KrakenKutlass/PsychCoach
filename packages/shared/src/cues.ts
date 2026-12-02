import type { ClientStance } from "./scenario";

/**
 * Client replies may contain non-verbal cues as stage directions in square brackets, e.g.
 * "[folds arms] I don't see the point." This splits a reply into cue and speech segments so
 * both apps can render cues distinctly (italic, muted) and screen readers announce them.
 */
export type ReplySegment = { kind: "cue"; text: string } | { kind: "speech"; text: string };

export function splitReply(text: string): ReplySegment[] {
  const out: ReplySegment[] = [];
  const re = /\[([^\]\n]{1,80})\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const before = text.slice(last, m.index).trim();
    if (before) out.push({ kind: "speech", text: before });
    out.push({ kind: "cue", text: m[1]!.trim() });
    last = m.index! + m[0].length;
  }
  const rest = text.slice(last).trim();
  if (rest) out.push({ kind: "speech", text: rest });
  return out;
}

/** Coarse, word-only description for the opt-in guided practice indicator (never a number). */
export const STANCE_WORDS: Record<ClientStance, string> = {
  settled: "settled",
  uneasy: "a little uneasy",
  irritated: "frustrated",
  leaving: "close to leaving",
  left: "has left",
};

/** Guided-practice wording: stance words when strained, otherwise how open the client seems. */
export function signalWords(stance: ClientStance, trust: number): string {
  if (stance !== "settled") return STANCE_WORDS[stance];
  if (trust < 0.3) return "guarded";
  if (trust < 0.55) return "cautious";
  if (trust < 0.75) return "more at ease";
  return "open";
}
