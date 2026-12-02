import { SIMULATOR_CONTEXT_MESSAGES, type ScenarioConfig } from "@psycoach/shared";
import { extractJson, type TextProvider } from "../ai/providers";
import { analyseUtterance } from "./analysis";
import { mockClientTurn } from "./mock-simulator";
import { LlmClientReplySchema, buildSimulatorPrompt, toChatHistory } from "./prompt";
import { updateState, withTimelinePoint, type SimulationState } from "./state";

export interface SimulatorResult {
  reply: string;
  state: SimulationState;
  provider: string;
  usage: { inputTokens: number; outputTokens: number };
}

/**
 * Produces the fictional client's next turn. The structured state update is always computed
 * server-side; the provider (LLM or offline mock) only produces the wording, constrained to the
 * disclosure items the state currently allows.
 */
export async function generateClientTurn(params: {
  config: ScenarioConfig;
  state: SimulationState;
  history: { speaker: "STUDENT" | "CLIENT" | "SYSTEM"; content: string }[];
  studentText: string;
  seed: string;
  provider: TextProvider | null;
  /** Sequence number of the student message, recorded on the comfort timeline. */
  studentSequenceNumber?: number | null;
}): Promise<SimulatorResult> {
  const { config, state, history, studentText, seed, provider } = params;
  const analysis = analyseUtterance(studentText);
  const next = withTimelinePoint(
    updateState(state, analysis, config, seed),
    params.studentSequenceNumber ?? null,
  );

  if (!provider) {
    const turn = mockClientTurn({
      config,
      stateBefore: state,
      stateAfter: next,
      studentText,
      seed,
    });
    return {
      reply: turn.reply,
      provider: "mock",
      usage: { inputTokens: 0, outputTokens: 0 },
      state: finalise(next, turn.disclosedIds, turn.lineKeys),
    };
  }

  const system = buildSimulatorPrompt({ config, state: next, analysis, studentText });
  const messages = toChatHistory(
    [...history, { speaker: "STUDENT", content: studentText }],
    SIMULATOR_CONTEXT_MESSAGES,
  );
  const result = await provider.complete({
    system,
    messages,
    maxTokens: 400,
    temperature: 0.8,
    json: true,
  });
  const parsed = LlmClientReplySchema.safeParse(extractJson(result.text));
  const reply = parsed.success ? parsed.data.reply.trim() : result.text.trim();
  if (!reply) throw new Error("Simulator returned an empty reply");

  // Only accept disclosure ids the state actually allowed this turn.
  const allowed = new Set(config.disclosureMap.map((d) => d.id));
  const ids = parsed.success ? parsed.data.disclosedIds.filter((id) => allowed.has(id)) : [];
  return { reply, provider: provider.id, usage: result.usage, state: finalise(next, ids, []) };
}

function finalise(
  state: SimulationState,
  disclosedIds: string[],
  lineKeys: string[],
): SimulationState {
  const fresh = disclosedIds.filter((id) => !state.disclosed.includes(id));
  return {
    ...state,
    disclosed: [...state.disclosed, ...fresh],
    lastDisclosureTurn: fresh.length ? state.studentTurns : state.lastDisclosureTurn,
    recentLines: [...state.recentLines, ...lineKeys].slice(-6),
  };
}
