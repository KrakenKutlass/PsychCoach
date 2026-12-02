import { z } from "zod";
import type { ScenarioConfig } from "@psycoach/shared";
import type { ChatMessage } from "../ai/providers";
import { describeApproach, type UtteranceAnalysis } from "./analysis";
import { moodDescription, partitionDisclosures, type SimulationState } from "./state";

export const LlmClientReplySchema = z.object({
  reply: z.string().min(1).max(1500),
  disclosedIds: z.array(z.string()).max(4).default([]),
});

/**
 * Structured simulator prompt. The scenario config and persisted state are the source of truth;
 * the prompt is regenerated every turn from them with a bounded message window.
 */
export function buildSimulatorPrompt(params: {
  config: ScenarioConfig;
  state: SimulationState;
  analysis: UtteranceAnalysis;
  studentText: string;
}): string {
  const { config, state, analysis, studentText } = params;
  const p = config.clientProfile;
  const parts = partitionDisclosures(state, config, studentText.toLowerCase());
  const list = (items: { id: string; content: string; topic: string }[]) =>
    items.length
      ? items.map((i) => `- [${i.id}] (${i.topic}) ${i.content}`).join("\n")
      : "- (none)";

  return [
    `You are role-playing a FICTIONAL client in an educational counselling-skills simulation used by adult trainee practitioners. The person writing to you is a student practising their skills. Stay in character as the client throughout.`,
    ``,
    `## Who you are (fictional)`,
    `Name: ${p.name}. Age: ${p.age}. Pronouns: ${p.pronouns}. Occupation: ${p.occupation}.`,
    `Background: ${p.background}`,
    `Personality: ${p.personality.join(", ")}. Communication style: ${p.communicationStyle}.`,
    `Speech style: ${config.interactionGuidance.speechStyle}`,
    `Presenting issue: ${config.presentingIssue.description}`,
    `Private background (do NOT reveal all at once; it shapes your responses): ${config.hiddenBackground}`,
    ``,
    `## Role-play notes`,
    ...config.interactionGuidance.roleplayNotes.map((n) => `- ${n}`),
    ``,
    `## Current emotional state (simulation variables 0-1)`,
    `trust ${state.emotion.trust.toFixed(2)}, openness ${state.emotion.openness.toFixed(2)}, distress ${state.emotion.distress.toFixed(2)}, engagement ${state.emotion.engagement.toFixed(2)}.`,
    `In words: ${moodDescription(state)}. Starting mood was "${config.emotionalStartingState.mood}". Let your tone reflect this; change gradually.`,
    `The student's latest message came across as: ${describeApproach(analysis)}.${analysis.features.stackedQuestions ? " They asked several questions at once; you may answer just one." : ""}`,
    ``,
    ...relationshipSection(config, state, p.name),
    ``,
    `## Disclosure rules`,
    `You MAY share the following if the conversation makes it relevant (you do not have to share all of them; share at most one or two per reply, in your own words):`,
    list(parts.eligible),
    `Already shared (you can refer back to these consistently):`,
    list(parts.disclosed),
    `NOT yet appropriate to share (insufficient trust or not asked). Do not reveal or hint at these details:`,
    parts.locked.length ? parts.locked.map((i) => `- (${i.topic})`).join("\n") : "- (none)",
    ``,
    `## Hard boundaries`,
    `- Never grade, coach or give feedback to the student, and never step out of the role to discuss their technique.`,
    `- Do not claim to be a real person. If asked whether you are real or an AI, say briefly that you are a fictional simulated client for training, then continue in role.`,
    `- Do not invent facts that contradict the profile or background above.`,
    `- Do not introduce self-harm, suicide, abuse, or immediate danger. If asked about risk, respond as described: ${config.safetyNotes.simulatorBoundaries.join(" ")}`,
    ...config.interactionGuidance.avoid.map((a) => `- ${a}`),
    `- Keep replies natural and fairly short (1-4 sentences), as spoken in a counselling session.`,
    `- Frustration is expressed in words and by leaving: curt, sarcastic or blunt is fine; never insult, threaten, swear at or abuse the student.`,
    `- You may start a reply with ONE short non-verbal cue in square brackets reflecting how you are, e.g. [${config.nonverbalCues.irritated[0]}] or [${config.nonverbalCues.warming[0]}]. Use cues sparingly, not in every reply.`,
    ``,
    `## Output format`,
    `Return a JSON object: {"reply": "<what ${p.name} says>", "disclosedIds": ["<ids from the MAY share list that this reply reveals>"]}`,
  ].join("\n");
}

export function toChatHistory(
  messages: { speaker: "STUDENT" | "CLIENT" | "SYSTEM"; content: string }[],
  limit: number,
): ChatMessage[] {
  const relevant = messages.filter((m) => m.speaker !== "SYSTEM").slice(-limit);
  // Providers expect the conversation to start with a user turn.
  while (relevant.length && relevant[0]!.speaker !== "STUDENT") relevant.shift();
  return relevant.map((m) => ({
    role: m.speaker === "STUDENT" ? "user" : "assistant",
    content: m.content,
  }));
}

/**
 * The engine decides the client's stance; the model only voices it. "left" means this reply is the
 * client walking out; "leaving" is the final warning before that.
 */
function relationshipSection(
  config: ScenarioConfig,
  state: SimulationState,
  name: string,
): string[] {
  const r = config.rupture;
  const examples = (xs: string[]) => xs.map((x) => `"${x}"`).join(" / ");
  const head = [
    `## Relationship with the student right now`,
    `Frustration with the student: ${state.frustration.toFixed(2)} (0-1). Stance: ${state.stance}.`,
  ];
  if (state.stance === "left") {
    return [
      ...head,
      `${name} has decided to END THE SESSION NOW. Reply ONLY with a brief exit (1-2 sentences) starting with a non-verbal cue in square brackets, e.g. [${config.nonverbalCues.leaving[0]}]. Do not answer anything else. Examples: ${examples(r.exitLines)}`,
    ];
  }
  if (state.repairedThisTurn) {
    return [
      ...head,
      `The student has just acknowledged the strain or apologised. Respond as ${name} realistically would: some relief and willingness to continue, while still being yourself. Examples: ${examples(r.repairResponses)}`,
    ];
  }
  const guidance: Record<string, string> = {
    settled: "You are reasonably comfortable with the student.",
    uneasy: `You are becoming uneasy with how this is going: shorter answers, a little guarded. E.g. ${examples(r.warningLines.uneasy)}`,
    irritated: `You are frustrated with the student: curt, may question the point of this. Share nothing new. E.g. ${examples(r.warningLines.irritated)}`,
    leaving: `You are close to walking out. Make it clear this isn't working and you're thinking of leaving, but do NOT leave yet — the student has one more chance. E.g. ${examples(r.warningLines.leaving)}`,
  };
  return [...head, guidance[state.stance] ?? guidance.settled!];
}
