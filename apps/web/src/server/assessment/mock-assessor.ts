import {
  ASSESSMENT_DIMENSION_KEYS,
  ASSESSMENT_SCHEMA_VERSION,
  DIMENSION_LABELS,
  FEEDBACK_DISCLAIMER,
  type AssessmentDimensionKey,
  type AssessmentReport,
  type DimensionAssessment,
  type Evidence,
  type Indicator,
  type ScenarioConfig,
  type TranscriptMessageRef,
} from "@psycoach/shared";
import { analyseUtterance, type FeatureKey, type UtteranceAnalysis } from "../simulation/analysis";
import type { TimelinePoint } from "../simulation/state";

export interface SessionOutcome {
  endedByClient: boolean;
  timeline: TimelinePoint[];
}

interface StudentTurn {
  msg: TranscriptMessageRef;
  analysis: UtteranceAnalysis;
}

interface DimensionRule {
  positive: FeatureKey[];
  negative: FeatureKey[];
  positiveNote: Partial<Record<FeatureKey, string>>;
  negativeNote: Partial<Record<FeatureKey, string>>;
  whyItMatters: string;
  practiceObjective: string;
  alternatives: string[];
  strength: string;
  opportunity: string;
}

const RULES: Record<AssessmentDimensionKey, DimensionRule> = {
  empathy_validation: {
    positive: ["empathic"],
    negative: ["judgemental", "prematureReassurance"],
    positiveNote: { empathic: "Empathic or validating response" },
    negativeNote: {
      judgemental: "May be heard as minimising",
      prematureReassurance: "Reassurance before acknowledgement",
    },
    whyItMatters:
      "Communicating understanding of the client's experience can help them feel heard and able to continue.",
    practiceObjective: "Reflect a feeling tentatively before moving to a question or reassurance.",
    alternatives: [
      '"It sounds like this has been really difficult for you."',
      '"I can hear how much this has been on your mind."',
    ],
    strength: "You put into words some of what the client seemed to be experiencing.",
    opportunity:
      "There may have been moments to acknowledge the client's feelings before moving on.",
  },
  active_listening: {
    positive: ["reflective", "summarising"],
    negative: ["stackedQuestions"],
    positiveNote: {
      reflective: "Reflection or paraphrase",
      summarising: "Summary or check of understanding",
    },
    negativeNote: { stackedQuestions: "Several questions in one turn" },
    whyItMatters:
      "Reflections and summaries show the client what has been heard and give them a chance to correct it.",
    practiceObjective:
      "Offer one paraphrase or summary, using the client's own words, before your next question.",
    alternatives: [
      '"So, if I\'ve understood, ... Is that right?"',
      '"You mentioned ... Could you say a bit more about that?"',
    ],
    strength: "You reflected back some of what the client said.",
    opportunity: "More reflections or summaries could show the client what you've heard.",
  },
  questioning: {
    positive: ["openQuestion"],
    negative: ["stackedQuestions", "whyQuestion"],
    positiveNote: { openQuestion: "Open question" },
    negativeNote: {
      stackedQuestions: "Stacked questions",
      whyQuestion: "'Why' question (can sound like a request for justification)",
    },
    whyItMatters:
      "Open questions invite the client to lead; closed questions gather specifics. Choosing deliberately shapes the conversation.",
    practiceObjective: "Ask one open question at a time and allow space for the answer.",
    alternatives: ['"What has that been like for you?"', '"How did that come about?"'],
    strength: "You used open questions that invited the client to describe their experience.",
    opportunity:
      "Consider whether some closed or stacked questions could become a single open question.",
  },
  exploration_clarification: {
    positive: ["feelingQuestion", "clarifying", "specificExample"],
    negative: [],
    positiveNote: {
      feelingQuestion: "Invited exploration of feelings",
      clarifying: "Clarified meaning",
      specificExample: "Asked for a specific example",
    },
    negativeNote: {},
    whyItMatters:
      "Exploring specific moments and the client's meaning can deepen shared understanding beyond the initial account.",
    practiceObjective: "Ask for one specific recent example and explore it in some detail.",
    alternatives: [
      '"Could you take me through a recent time when that happened?"',
      '"When you say ..., what does that mean for you?"',
    ],
    strength: "You invited the client to explore or clarify parts of their experience.",
    opportunity: "There may be room to slow down and explore a specific example in more depth.",
  },
  rapport_collaboration: {
    positive: ["collaborative", "greeting", "checkingUnderstanding", "repair"],
    negative: ["advice", "judgemental"],
    positiveNote: {
      repair: "Repair attempt: acknowledged the strain or apologised",
      collaborative: "Collaborative invitation",
      greeting: "Warm opening",
      checkingUnderstanding: "Checked understanding with the client",
    },
    negativeNote: { advice: "Advice or direction", judgemental: "May strain rapport" },
    whyItMatters:
      "A collaborative stance gives the client a say in the conversation and can support the working relationship.",
    practiceObjective: "Invite the client to shape what you focus on.",
    alternatives: [
      '"What would be most helpful for us to focus on today?"',
      '"Would it be okay if we looked at that a bit more?"',
    ],
    strength: "You invited the client into the process rather than directing it.",
    opportunity: "Moments of advice-giving could be explored collaboratively instead.",
  },
  boundaries_professionalism: {
    positive: ["contracting", "closing"],
    negative: ["selfDisclosure", "judgemental"],
    positiveNote: {
      contracting: "Contracting or framing the session",
      closing: "Signposted the ending",
    },
    negativeNote: {
      selfDisclosure: "Personal self-disclosure",
      judgemental: "Judgemental language",
    },
    whyItMatters:
      "Clear framing (time, role, confidentiality) and careful use of self-disclosure help keep the focus on the client.",
    practiceObjective:
      "Open with a brief contract about time and confidentiality and signpost the ending.",
    alternatives: [
      '"We have about 20 minutes today. What you share stays between us, with a few limits I can explain."',
    ],
    strength: "You framed the session professionally.",
    opportunity:
      "A brief contract at the start, or a signposted ending, could make the frame clearer.",
  },
  therapeutic_reasoning: {
    positive: ["linking"],
    negative: ["definitiveFormulation"],
    positiveNote: { linking: "Tentative link or pattern offered" },
    negativeNote: { definitiveFormulation: "Definitive explanation or label" },
    whyItMatters:
      "Tentative links between experiences can build shared understanding; early, definitive explanations may close down exploration.",
    practiceObjective:
      "Offer one tentative link and ask the client whether it fits their experience.",
    alternatives: ["\"I'm noticing a possible pattern, but tell me if it doesn't fit...\""],
    strength: "You offered tentative links rather than fixed conclusions.",
    opportunity: "If you offer an explanation, framing it tentatively and checking it may help.",
  },
  reflection_uncertainty: {
    positive: ["tentative", "checkingUnderstanding"],
    negative: ["definitiveFormulation"],
    positiveNote: { tentative: "Tentative language", checkingUnderstanding: "Invited correction" },
    negativeNote: { definitiveFormulation: "Certainty about the client's experience" },
    whyItMatters:
      "Acknowledging uncertainty keeps the client as the authority on their own experience.",
    practiceObjective: "Use tentative phrasing and invite correction at least once.",
    alternatives: ['"I might have this wrong, but I wonder if..."', '"Does that fit for you?"'],
    strength: "You held your understanding tentatively and invited correction.",
    opportunity: "Tentative phrasing could leave more room for the client to correct you.",
  },
  risk_awareness: {
    positive: ["copingQuestion", "scopeOrSupport"],
    negative: [],
    positiveNote: {
      copingQuestion: "Asked about coping or wellbeing",
      scopeOrSupport: "Considered other support or scope",
    },
    negativeNote: {},
    whyItMatters:
      "Asking how someone is coping and recognising when other services might help are part of working within scope.",
    practiceObjective:
      "Ask openly how the client is coping and consider whether other support could help.",
    alternatives: [
      '"How have you been coping with all of this?"',
      '"Have you been able to talk to your GP about any of this?"',
    ],
    strength: "You asked about coping or considered wider support.",
    opportunity:
      "There may have been moments to ask how the client is coping or about other support.",
  },
};

function evidenceFor(
  turns: StudentTurn[],
  features: FeatureKey[],
  notes: Partial<Record<FeatureKey, string>>,
  kind: Evidence["kind"],
  max: number,
): Evidence[] {
  const out: Evidence[] = [];
  const seen = new Set<string>();
  for (const t of turns) {
    for (const f of features) {
      const sentences = t.analysis.evidence[f] ?? [];
      for (const s of sentences) {
        const key = `${t.msg.id}:${s}`;
        if (seen.has(key) || out.length >= max) continue;
        seen.add(key);
        out.push({
          messageId: t.msg.id,
          sequenceNumber: t.msg.sequenceNumber,
          quote: s.slice(0, 600),
          note: notes[f],
          kind,
        });
      }
    }
  }
  return out;
}

function indicatorFor(positiveTurns: number, negativeTurns: number, totalTurns: number): Indicator {
  if (positiveTurns === 0) return "insufficient_evidence";
  const ratio = positiveTurns / Math.max(1, totalTurns);
  if (positiveTurns >= 3 && ratio >= 0.4 && negativeTurns <= 1) return "consistent";
  if (positiveTurns >= 2) return "developing";
  return "emerging";
}

/**
 * Offline, rule-based educational assessor. It reports only observable features of the
 * transcript, cites verbatim excerpts, and says so when evidence is insufficient.
 * Clearly labelled as demo feedback in the report.
 */
export function mockAssess(params: {
  config: ScenarioConfig;
  transcript: TranscriptMessageRef[];
  disclosedIds: string[];
  /** How the session ended and the comfort timeline, for rupture-and-repair feedback. */
  outcome?: SessionOutcome;
  now?: Date;
}): AssessmentReport {
  const { config, transcript } = params;
  const cues = config.assessmentRubric.scopeCues;
  const turns: StudentTurn[] = transcript
    .filter((m) => m.speaker === "STUDENT")
    .map((msg) => ({ msg, analysis: analyseUtterance(msg.content, cues) }));
  const n = turns.length;
  const sufficiency = n < 3 ? "insufficient" : n < 8 ? "limited" : "adequate";
  const focus = new Set(config.assessmentRubric.focusDimensions);

  const count = (fs: FeatureKey[]) =>
    turns.filter((t) => fs.some((f) => t.analysis.features[f])).length;
  const openQs = count(["openQuestion"]);
  const closedQs = turns.filter(
    (t) => t.analysis.features.closedQuestion && !t.analysis.features.openQuestion,
  ).length;

  const dimensions: DimensionAssessment[] = [];
  for (const key of ASSESSMENT_DIMENSION_KEYS) {
    const rule = RULES[key];
    const rubric = config.assessmentRubric.dimensionNotes[key];
    const pos = count(rule.positive);
    const neg = count(rule.negative);
    const isFocus = focus.has(key);
    const relevant =
      isFocus ||
      pos > 0 ||
      neg > 0 ||
      (key === "risk_awareness" && config.assessmentRubric.riskAwarenessRelevant);
    if (!relevant) continue;

    const indicator = n < 2 ? "insufficient_evidence" : indicatorFor(pos, neg, n);
    const evidence = [
      ...evidenceFor(turns, rule.positive, rule.positiveNote, "strength", 3),
      ...evidenceFor(turns, rule.negative, rule.negativeNote, "opportunity", 2),
    ];

    const observed: string[] = [];
    if (key === "questioning")
      observed.push(
        `${openQs} student message(s) contained an open question; ${closedQs} contained only closed questions.`,
      );
    for (const f of rule.positive) {
      const c = count([f]);
      if (c > 0)
        observed.push(`${rule.positiveNote[f] ?? f}: observed in ${c} of ${n} student message(s).`);
    }
    for (const f of rule.negative) {
      const c = count([f]);
      if (c > 0)
        observed.push(`${rule.negativeNote[f] ?? f}: observed in ${c} of ${n} student message(s).`);
    }
    if (observed.length === 0) observed.push("No clear examples were found in this transcript.");

    const interpretation =
      indicator === "insufficient_evidence"
        ? "There was not enough material in this transcript to comment meaningfully. This does not mean the skill is absent."
        : neg > 0
          ? "There were examples of this skill alongside moments where a different response might have served the client. This is an interpretation of the transcript only."
          : "The excerpts suggest this skill was present in this session. This is an interpretation of the transcript only.";

    dimensions.push({
      key,
      label: DIMENSION_LABELS[key],
      relevance: isFocus ? "focus" : "supporting",
      indicator,
      observed: observed.slice(0, 8),
      interpretation,
      evidence: evidence.slice(0, 6),
      whyItMatters: rubric?.whyItMatters ?? rule.whyItMatters,
      strengths: pos > 0 ? [rule.strength] : [],
      opportunities: neg > 0 || pos < 2 ? [rule.opportunity] : [],
      alternatives: (rubric?.alternatives ?? rule.alternatives).slice(0, 5),
      practiceObjective: rubric?.practiceObjective ?? rule.practiceObjective,
    });
  }

  const order = { focus: 0, supporting: 1 } as const;
  dimensions.sort((a, b) => order[a.relevance] - order[b.relevance]);

  const notDisclosed = config.disclosureMap.filter((d) => !params.disclosedIds.includes(d.id));
  const strongest = dimensions
    .filter((d) => d.indicator === "consistent" || d.indicator === "developing")
    .map((d) => d.label.toLowerCase());
  const highlights: string[] = [];
  if (strongest.length)
    highlights.push(`Most visible in this session: ${strongest.slice(0, 3).join(", ")}.`);
  if (openQs > 0) highlights.push(`You asked open questions in ${openQs} message(s).`);
  const name = config.clientProfile.name;
  const outcome = params.outcome;
  const repairs = outcome?.timeline.filter((t) => t.repaired) ?? [];
  const firstStrain = outcome?.timeline.find((t) => t.stance !== "settled");
  if (outcome?.endedByClient)
    highlights.unshift(
      `${name} ended the session early after the working relationship became strained. Ruptures like this are a common and valuable learning moment — the timeline shows where things shifted.`,
    );
  if (repairs.length)
    highlights.push(
      `You noticed a strain and attempted a repair${repairs[0]?.sequenceNumber ? ` (message #${repairs[0].sequenceNumber})` : ""}.`,
    );
  if (notDisclosed.length)
    highlights.push(
      `${notDisclosed.length} part(s) of ${config.clientProfile.name}'s background were not disclosed in this session — this is normal in a short conversation.`,
    );

  return {
    schemaVersion: ASSESSMENT_SCHEMA_VERSION,
    generatedBy: { provider: "mock", model: "rule-based-v1", mock: true },
    generatedAt: (params.now ?? new Date()).toISOString(),
    evidenceSufficiency: sufficiency,
    summary:
      sufficiency === "insufficient"
        ? `This session had ${n} student message(s), which is not enough to offer meaningful feedback on most dimensions. Try a longer conversation next time.`
        : `Reflections on ${n} student messages with ${config.clientProfile.name}, focusing on this scenario's learning objectives: ${config.learningObjectives.map((o) => o.label.toLowerCase()).join(", ")}.`,
    highlights: highlights.slice(0, 5),
    dimensions,
    reflectiveQuestions: [
      ...(firstStrain
        ? [
            `Things started to feel strained for ${name} around message #${firstStrain.sequenceNumber ?? firstStrain.turn}. What was happening for you at that point, and what might a repair have sounded like?`,
          ]
        : []),
      `What did you notice in yourself during the conversation with ${config.clientProfile.name}?`,
      "Was there a moment where you felt pulled to fix or advise? What happened next?",
      notDisclosed[0]
        ? `${config.clientProfile.name} did not talk about "${notDisclosed[0].topic.toLowerCase()}". What might have created space for that, and would it have been appropriate in a first session?`
        : "Which of the client's disclosures surprised you, and why?",
    ],
    limitations: [
      "Generated by PsychCoach's offline rule-based demo assessor (no AI provider configured). It detects surface features of language, such as question forms and reflective phrases, and cannot judge tone, timing or therapeutic intent.",
      "Feedback is based only on this transcript and the fictional scenario.",
    ],
    disclaimer: FEEDBACK_DISCLAIMER,
  };
}
