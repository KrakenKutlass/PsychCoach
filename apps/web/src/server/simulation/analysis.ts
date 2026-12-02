/**
 * Lightweight, transparent heuristics describing the *form* of a student utterance
 * (questions, reflections, advice...). Used by the offline simulator to update the fictional
 * client's state, and by the mock assessor to locate evidence. These are teaching heuristics,
 * not a model of how real clients or practitioners behave.
 */

export const FEATURE_KEYS = [
  "greeting",
  "openQuestion",
  "closedQuestion",
  "whyQuestion",
  "stackedQuestions",
  "empathic",
  "reflective",
  "summarising",
  "feelingQuestion",
  "clarifying",
  "specificExample",
  "collaborative",
  "tentative",
  "checkingUnderstanding",
  "contracting",
  "closing",
  "advice",
  "judgemental",
  "prematureReassurance",
  "selfDisclosure",
  "definitiveFormulation",
  "linking",
  "scopeOrSupport",
  "copingQuestion",
  "askedIfReal",
  "repair",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export interface UtteranceAnalysis {
  features: Record<FeatureKey, boolean>;
  /** Verbatim sentences from the utterance that triggered each feature (for evidence). */
  evidence: Partial<Record<FeatureKey, string[]>>;
  questionCount: number;
  /** The final question asked (clients in some scenarios respond only to the last of several). */
  lastQuestion: string | null;
  wordCount: number;
  lower: string;
}

const PATTERNS: Partial<Record<FeatureKey, RegExp>> = {
  greeting:
    /^\s*(hi|hello|hey|good (morning|afternoon|evening)|welcome|nice to meet you|thanks for coming)\b/i,
  empathic:
    /\b(it |that )?sounds (like|as though|as if|really|so|quite|hard|difficult|painful|exhausting|overwhelming|lonely|frustrating)|\bi can (hear|imagine|see|understand)|\bthat must\b|\bmust (be|have been|feel)\b|\bmakes (a lot of |complete )?sense\b|\bunderstandabl[ey]\b|\bno wonder\b|\bthat'?s (really |so |a )?(hard|difficult|tough|a lot|painful)\b|\bi'?m (so |really )?sorry (to hear|that|you)\b|\bit'?s (completely |totally )?(okay|ok|natural|understandable) to (feel|be)\b/i,
  reflective:
    /\b(so )?you'?re (saying|feeling|describing)\b|\byou (mentioned|said|described|feel|felt)\b|\bwhat i'?m hearing\b|\bif i'?ve understood\b|\bit seems (like|as though|that) you\b|\bso for you\b|\bin other words\b|\bpart of you\b|\byou'?ve been\b/i,
  summarising:
    /\b(to summari[sz]e|in summary|let me (check|see if)|can i check|so far (we|you)|if i (could|can|might) summari[sz]e|have i got (that|this) right|there'?s (a lot|quite a lot) here)\b/i,
  feelingQuestion:
    /\bhow (do|did|does) (that|it|this) (make you )?feel\b|\bhow are you feeling\b|\bhow do you feel\b|\bwhat (was|is|'s) (that|it) like\b|\bwhat'?s that like\b|\bhow (has|have) (that|it|things) been for you\b|\bfeel(ing)? about\b|\bwhat (goes|went|was going) through your (mind|head)\b|\bwhat (do|did) you (notice|tell yourself|say to yourself)\b|\bwhat thoughts\b/i,
  clarifying:
    /\bwhat do you mean\b|\bcan you say more\b|\bcould you say (a bit )?more\b|\btell me more\b|\bsay a (bit|little) more\b|\bwhen you say\b|\bhelp me understand\b|\bwhat does .{1,30} mean (to|for) you\b/i,
  specificExample:
    /\b(for example|an example|a recent (time|example|moment)|the last time|a specific|one moment|take me through|talk me through|walk me through)\b/i,
  collaborative:
    /\bwould it be (ok|okay|alright|all right|helpful|useful)\b|\bis it (ok|okay|alright) (if|to)\b|\bwhat would (be|feel) (most |more )?(helpful|useful|important)\b|\btogether\b|\bshall we\b|\bhow would you feel about\b|\bwould you like to\b|\bwhere would you like\b|\bwhat would you like\b|\bit'?s (up to you|your choice|your call)\b|\bwe could\b|\bwhat do you think\b/i,
  tentative:
    /\bi wonder\b|\bperhaps\b|\bmaybe\b|\bi'?m not (sure|certain)\b|\bcorrect me\b|\btell me if\b|\bi could be wrong\b|\bi may be wrong\b|\bi might be wrong\b|\bit might be\b|\bpossibly\b/i,
  checkingUnderstanding:
    /\bdoes that (fit|sound right|make sense|ring true)\b|\bhave i (got|understood) (that|this|it) right\b|\bis that (right|about right|fair)\b|\bam i (right|close)\b|\bdid i get that\b/i,
  contracting:
    /\bconfidential(ity)?\b|\bour time\b|\bwe have (about |around )?\d+ (minutes|mins)\b|\bminutes today\b|\bbefore we (start|begin)\b|\bmy name is\b|\bi'?m a (student|trainee)\b|\bhow (this|these sessions?) works?\b|\bwhat you share (here|with me)\b/i,
  closing:
    /\b(we'?re|we are) (nearly|almost|coming up to|close to) (at |out of )?(time|the end)\b|\b(end|stop|finish) (here|there|for today)\b|\bthat'?s (all|our) time\b|\bnext (week|session|time)\b|\bgoodbye\b|\bbye\b|\bthank you for (coming|today|sharing|talking)\b/i,
  advice:
    /\byou should\b|\byou need to\b|\byou have to\b|\byou must\b|\bhave you tried\b|\bwhy don'?t you\b|\bi'?d (suggest|recommend|advise)\b|\bmy advice\b|\bwhat you need (to do )?is\b|\bjust (try|do|stop|relax|think|go|focus)\b|\byou could try\b|\btry to\b|\bthe best thing (to do|would be)\b/i,
  judgemental:
    /\bthat'?s (silly|ridiculous|irrational|stupid|wrong|crazy|dramatic)\b|\byou'?re (overreacting|being (dramatic|silly|irrational)|wrong|lazy)\b|\bcalm down\b|\bget over (it|him|her|them)\b|\bman up\b|\bpull yourself together\b|\bstop (worrying|being|complaining)\b|\bit'?s not (that|a) big deal\b|\beveryone (feels|gets|goes through)\b|\bat least you\b|\bjust get on with\b/i,
  prematureReassurance:
    /\bdon'?t worry\b|\bit'?ll (all )?be (fine|ok|okay|alright)\b|\byou'?ll be (fine|ok|okay|alright)\b|\bi'?m sure (it|you|they)\b|\bnothing to worry about\b/i,
  selfDisclosure:
    /\bwhen i was\b|\bi also (have|had|went|feel|felt|get|struggle)\b|\bsame (thing )?happened to me\b|\bin my (own )?experience\b|\bi went through\b|\bi used to (feel|get|have)\b/i,
  definitiveFormulation:
    /\bthe (real )?problem is\b|\byou (clearly |obviously )?have (anxiety|depression|ocd|ptsd|a disorder)\b|\bwhat you'?re experiencing is\b|\bthis is (clearly|obviously|definitely)\b|\byou are (clearly|obviously)\b|\bthat'?s (just |clearly )?(a|your) (cognitive distortion|distortion)\b/i,
  linking:
    /\bi wonder (if|whether) .{3,80} (connect|link|relate|feed|because|when)|\b(connect(ed|ion)?|link(ed)?|relate[sd]?) (to|with)\b|\bpattern\b|\bseems to (happen|come up) when\b|\bfeed into\b/i,
  scopeOrSupport:
    /\bgp\b|\bdoctor\b|\bsupport (service|services|available|group|line)\b|\brefer(ral)?\b|\bother (support|help|services)\b|\bsomeone else (to talk|who)\b|\bcarers?\b|\bfinancial advice\b|\bdebt advice\b|\bcitizens advice\b|\bstudent support\b|\boccupational health\b/i,
  copingQuestion:
    /\bhow (are|have) you (been )?coping\b|\bhow do you cope\b|\bwhat helps\b|\bwhat (do|have) you (do|done|been doing) to (cope|manage|get through|switch off)\b|\bhow do you (switch off|unwind|manage)\b|\bare you (safe|okay|ok) (at the moment|right now)?\b|\blook after yourself\b/i,
  // Attempts to repair a strained relationship: acknowledging, apologising, inviting feedback.
  // "sorry to hear" is empathy, not repair, so it is excluded.
  repair:
    /\bi'?m (really |so )?sorry(?! to hear| that you| you)\b|\bi apologi[sz]e\b|\bthat came out wrong\b|\bi got that wrong\b|\byou'?re right\b|\bi (may|might) have (upset|annoyed|frustrated|rushed|pushed|lectured)\b|\bhave i (upset|annoyed|frustrated|rushed)\b|\bdid i (upset|annoy|frustrate)\b|\bi can see (that )?(you'?re|this is) (frustrat|annoy|irritat|getting)\w*|\bit (sounds|seems) like i'?ve\b|\blet me (step back|slow down|take a step back)\b|\bthat wasn'?t (helpful|fair)\b|\bhow is this (feeling|going) for you\b|\bwhat'?s it like (talking|being here)\b|\bi'?ll (stop|back off)\b|\bi didn'?t mean to\b/i,
  askedIfReal:
    /\bare you (a )?(real|human|an ai|a bot|a robot|a person)\b|\bis this (real|an ai)\b/i,
};

const OPEN_STARTERS =
  /^(what|how|in what way|tell me|could you (tell|describe|say|talk|walk)|can you (tell|describe|say|talk|walk)|would you (tell|describe|say|talk)|describe|talk me|walk me|say more|i wonder what|i'?m wondering what|where|when you|which)\b/i;
const CLOSED_STARTERS =
  /^(do|does|did|is|are|was|were|have|has|had|can|could|would|will|should|shall|am|isn'?t|aren'?t|don'?t|didn'?t|haven'?t|won'?t)\b/i;
const OPEN_INVITATIONS =
  /\b(tell me (more|about)|say (a bit |a little )?more|talk me through|walk me through)\b/i;

/** Splits into sentences while keeping verbatim text for evidence quotes. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const stripLeadIn = (s: string) =>
  s.replace(/^(and|so|okay|ok|right|mm|hmm|well|and so|i see|yeah|yes|sure)[,.]?\s+/i, "");

export function analyseUtterance(text: string, extraScopeCues: string[] = []): UtteranceAnalysis {
  const sentences = splitSentences(text);
  const features = Object.fromEntries(FEATURE_KEYS.map((k) => [k, false])) as Record<
    FeatureKey,
    boolean
  >;
  const evidence: Partial<Record<FeatureKey, string[]>> = {};
  const mark = (k: FeatureKey, sentence: string) => {
    features[k] = true;
    const list = (evidence[k] ??= []);
    if (!list.includes(sentence)) list.push(sentence);
  };

  let questionCount = 0;
  let lastQuestion: string | null = null;
  const cues = extraScopeCues.map((c) => c.toLowerCase()).filter((c) => c.length > 1);

  for (const sentence of sentences) {
    const lowered = sentence.toLowerCase();
    for (const [key, re] of Object.entries(PATTERNS) as [FeatureKey, RegExp][]) {
      if (re.test(sentence)) mark(key, sentence);
    }
    if (
      cues.some((c) =>
        new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowered),
      )
    ) {
      mark("scopeOrSupport", sentence);
    }
    const core = stripLeadIn(sentence);
    const isQuestion = sentence.endsWith("?");
    if (isQuestion || OPEN_INVITATIONS.test(sentence)) {
      if (isQuestion) {
        questionCount++;
        lastQuestion = sentence;
      }
      if (/^why\b/i.test(core)) {
        mark("whyQuestion", sentence);
        mark("openQuestion", sentence);
      } else if (OPEN_STARTERS.test(core) || OPEN_INVITATIONS.test(sentence)) {
        mark("openQuestion", sentence);
      } else if (CLOSED_STARTERS.test(core) || isQuestion) {
        // "Is it okay if..." and "Would you like to..." are collaborative, not information-closing.
        if (!features.collaborative || !PATTERNS.collaborative!.test(sentence))
          mark("closedQuestion", sentence);
      }
    }
  }
  // Two or more distinct questions in one turn count as "stacked" (the client may answer only one).
  const questions = sentences.filter((s) => s.endsWith("?"));
  if (questions.length >= 2) for (const q of questions) mark("stackedQuestions", q);
  return {
    features,
    evidence,
    questionCount,
    lastQuestion,
    wordCount: text.trim().split(/\s+/).filter(Boolean).length,
    lower: text.toLowerCase(),
  };
}

/** Broad "exploratory" move used for disclosure pacing. */
export function isExploratory(a: UtteranceAnalysis): boolean {
  const f = a.features;
  return (
    f.openQuestion ||
    f.reflective ||
    f.empathic ||
    f.feelingQuestion ||
    f.summarising ||
    f.clarifying ||
    f.specificExample
  );
}

/** A coarse label for the student's last move, given to LLM simulators as context. */
export function describeApproach(a: UtteranceAnalysis): string {
  const f = a.features;
  const parts: string[] = [];
  if (f.judgemental) parts.push("judgemental or minimising");
  if (f.advice) parts.push("advice-giving");
  if (f.stackedQuestions) parts.push("several questions at once");
  if (f.empathic) parts.push("empathic");
  if (f.reflective || f.summarising) parts.push("reflective");
  if (f.openQuestion) parts.push("open question");
  if (f.closedQuestion && !f.openQuestion) parts.push("closed question");
  if (f.collaborative) parts.push("collaborative");
  return parts.length ? parts.join(", ") : "neutral";
}
