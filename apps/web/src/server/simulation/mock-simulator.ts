import type { DisclosureItem, ScenarioConfig } from "@psycoach/shared";
import { analyseUtterance, isExploratory, type UtteranceAnalysis } from "./analysis";
import { jitter, keywordScore, partitionDisclosures, type SimulationState } from "./state";

type LineKind = keyof ScenarioConfig["mockDialogue"];

export interface ClientTurn {
  reply: string;
  disclosedIds: string[];
  /** Keys of canned lines used, so the offline simulator avoids repeating itself. */
  lineKeys: string[];
}

function pickLine(
  config: ScenarioConfig,
  kind: LineKind,
  seed: string,
  avoid: string[],
): { text: string; key: string } {
  const lines = config.mockDialogue[kind];
  const start = Math.floor(((jitter(seed + kind) + 1) / 2) * lines.length) % lines.length;
  for (let i = 0; i < lines.length; i++) {
    const idx = (start + i) % lines.length;
    const key = `${kind}:${idx}`;
    if (!avoid.includes(key) || i === lines.length - 1) return { text: lines[idx]!, key };
  }
  return { text: lines[0]!, key: `${kind}:0` };
}

function chooseDisclosure(
  analysis: UtteranceAnalysis,
  state: SimulationState,
  config: ScenarioConfig,
  focusText: string,
): DisclosureItem | null {
  const { eligible } = partitionDisclosures(state, config, focusText);
  if (eligible.length === 0) return null;
  const scored = eligible
    .map((item) => ({ item, score: keywordScore(item, focusText) }))
    .sort((a, b) => b.score - a.score);
  if (scored[0]!.score > 0) return scored[0]!.item;
  // Without a topical cue, only volunteer something after an exploratory move.
  if (!isExploratory(analysis)) return null;
  const tierOrder = { initial: 0, exploration: 1, rapport: 2, withheld: 3 } as const;
  const volunteerable = eligible
    .filter((i) => i.tier !== "withheld")
    .sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier]);
  // A guarded client volunteers less: with low openness, wait between disclosures.
  if (state.emotion.openness < 0.35 && state.studentTurns - state.lastDisclosureTurn < 2)
    return null;
  return volunteerable[0] ?? null;
}

/**
 * Offline, rule-based fictional client. Clearly labelled as a demo simulator in the UI.
 * It is deterministic for a given session and turn, scenario-bounded, and never invents facts:
 * all content comes from the scenario's disclosure map and mock dialogue lines.
 */
function baseClientTurn(params: {
  config: ScenarioConfig;
  stateBefore: SimulationState;
  stateAfter: SimulationState;
  studentText: string;
  seed: string;
}): ClientTurn {
  const { config, stateAfter, studentText, seed } = params;
  const analysis = analyseUtterance(studentText);
  const f = analysis.features;
  const avoid = stateAfter.recentLines;
  const used: string[] = [];
  const line = (kind: LineKind) => {
    const l = pickLine(config, kind, `${seed}:${used.length}`, [...avoid, ...used]);
    used.push(l.key);
    return l.text;
  };

  if (f.askedIfReal) {
    return {
      reply: `I'm a fictional client in a training simulation, not a real person. But I'm happy to carry on as ${config.clientProfile.name}.`,
      disclosedIds: [],
      lineKeys: used,
    };
  }

  // Some clients answer only the last of several questions.
  const focusText = (
    f.stackedQuestions && analysis.lastQuestion ? analysis.lastQuestion : studentText
  ).toLowerCase();
  const isFirstTurn = params.stateBefore.studentTurns === 0;

  if (f.judgemental) return { reply: line("defensive"), disclosedIds: [], lineKeys: used };
  if (f.closing && !f.openQuestion)
    return { reply: line("closing"), disclosedIds: [], lineKeys: used };

  const parts: string[] = [];
  if (isFirstTurn) parts.push(line("openers"));

  if (f.advice && !f.empathic) {
    parts.push(line("adviceResponse"));
    return { reply: parts.join(" "), disclosedIds: [], lineKeys: used };
  }

  if ((f.empathic || f.reflective || f.summarising) && stateAfter.emotion.trust >= 0.25) {
    parts.push(line("feltHeard"));
  }

  const disclosure = chooseDisclosure(analysis, stateAfter, config, focusText);
  if (disclosure) {
    if (f.closedQuestion && !f.openQuestion && stateAfter.emotion.openness < 0.45)
      parts.push(line("closedAnswer"));
    parts.push(disclosure.content);
    return { reply: parts.join(" "), disclosedIds: [disclosure.id], lineKeys: used };
  }

  if (f.closedQuestion && !f.openQuestion) parts.push(line("closedAnswer"));
  else if (
    !isFirstTurn &&
    analysis.questionCount === 0 &&
    !f.empathic &&
    !f.reflective &&
    !f.summarising
  )
    parts.push(line(analysis.wordCount <= 3 ? "neutral" : "unsure"));
  else if (parts.length === 0 || (isFirstTurn && !f.openQuestion)) parts.push(line("neutral"));
  else if (!f.empathic && !f.reflective) parts.push(line("neutral"));

  return { reply: parts.join(" "), disclosedIds: [], lineKeys: used };
}

const STANCE_RANK = { settled: 0, uneasy: 1, irritated: 2, leaving: 3, left: 4 } as const;

function pickFrom(items: string[], seed: string): string {
  return items[Math.floor(((jitter(seed) + 1) / 2) * items.length) % items.length]!;
}

/**
 * Offline, rule-based fictional client (clearly labelled as a demo simulator in the UI).
 * Rupture layer over the base reply: final warning, walk-out, response to repair, and
 * non-verbal cues — all drawn from the scenario's own content.
 */
export function mockClientTurn(params: {
  config: ScenarioConfig;
  stateBefore: SimulationState;
  stateAfter: SimulationState;
  studentText: string;
  seed: string;
}): ClientTurn {
  const { config, stateBefore, stateAfter, seed } = params;
  const r = config.rupture;
  const cues = config.nonverbalCues;
  const before = stateBefore.stance;
  const after = stateAfter.stance;
  const cue = (kind: keyof typeof cues) => `[${pickFrom(cues[kind], `${seed}:cue:${kind}`)}]`;

  if (after === "left") {
    return {
      reply: `${cue("leaving")} ${pickFrom(r.exitLines, `${seed}:exit`)}`,
      disclosedIds: [],
      lineKeys: [],
    };
  }
  if (stateAfter.repairedThisTurn) {
    return {
      reply: `${cue("warming")} ${pickFrom(r.repairResponses, `${seed}:repair`)}`,
      disclosedIds: [],
      lineKeys: [],
    };
  }
  if (after === "leaving") {
    return {
      reply: `${cue("leaving")} ${pickFrom(r.warningLines.leaving, `${seed}:warn`)}`,
      disclosedIds: [],
      lineKeys: [],
    };
  }
  if (STANCE_RANK[after] > STANCE_RANK[before] && (after === "uneasy" || after === "irritated")) {
    return {
      reply: `${cue(after)} ${pickFrom(r.warningLines[after], `${seed}:warn`)}`,
      disclosedIds: [],
      lineKeys: [],
    };
  }

  const base = baseClientTurn(params);
  if (STANCE_RANK[after] < STANCE_RANK[before])
    return { ...base, reply: `${cue("warming")} ${base.reply}` };
  // Occasional cue reflecting the current state, so non-verbal signals are part of the conversation.
  if (jitter(`${seed}:cuechance`) > 0.35) {
    const kind =
      after === "settled" ? (stateAfter.emotion.trust > 0.6 ? "warming" : "settled") : after;
    return { ...base, reply: `${cue(kind)} ${base.reply}` };
  }
  return base;
}
