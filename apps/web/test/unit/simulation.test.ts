import { describe, expect, it } from "vitest";
import { analyseUtterance } from "@/server/simulation/analysis";
import {
  initialState,
  partitionDisclosures,
  updateState,
  type SimulationState,
} from "@/server/simulation/state";
import { generateClientTurn } from "@/server/simulation/simulator";
import type { TextProvider } from "@/server/ai/providers";
import { loadScenario } from "./fixtures";

const leah = loadScenario("anxious-student");
const alex = loadScenario("reluctant-client");

async function converse(config = leah, lines: string[], seed = "s") {
  let state = initialState(config);
  const history: { speaker: "STUDENT" | "CLIENT"; content: string }[] = [];
  const replies: string[] = [];
  for (const [i, line] of lines.entries()) {
    const r = await generateClientTurn({
      config,
      state,
      history,
      studentText: line,
      seed: `${seed}:${i}`,
      provider: null,
    });
    state = r.state;
    history.push({ speaker: "STUDENT", content: line }, { speaker: "CLIENT", content: r.reply });
    replies.push(r.reply);
  }
  return { state, replies };
}

describe("utterance analysis", () => {
  it("distinguishes open, closed and stacked questions", () => {
    expect(analyseUtterance("What has that been like for you?").features.openQuestion).toBe(true);
    expect(analyseUtterance("Did you sleep last night?").features.closedQuestion).toBe(true);
    const stacked = analyseUtterance("Do you sleep? Are you eating? What about friends?");
    expect(stacked.features.stackedQuestions).toBe(true);
    expect(stacked.lastQuestion).toBe("What about friends?");
  });
  it("detects empathy, reflection, advice and judgement", () => {
    expect(analyseUtterance("It sounds like that's been really hard.").features.empathic).toBe(
      true,
    );
    expect(analyseUtterance("So you're saying the evenings are worst.").features.reflective).toBe(
      true,
    );
    expect(analyseUtterance("You should make a timetable.").features.advice).toBe(true);
    expect(analyseUtterance("That's silly, calm down.").features.judgemental).toBe(true);
  });
  it("keeps verbatim evidence sentences", () => {
    const text = "Hello Leah. It sounds like this has been weighing on you. What's it been like?";
    const a = analyseUtterance(text);
    for (const s of a.evidence.empathic ?? []) expect(text.includes(s)).toBe(true);
  });
});

describe("emotional state", () => {
  it("changes gradually and stays within scenario bounds", () => {
    let state = initialState(alex);
    for (let i = 0; i < 30; i++) {
      const prev = state.emotion.trust;
      state = updateState(
        state,
        analyseUtterance(
          "It sounds really hard, and that makes sense. Would it be okay to explore that together?",
        ),
        alex,
        `x${i}`,
      );
      expect(Math.abs(state.emotion.trust - prev)).toBeLessThanOrEqual(
        alex.stateDynamics.maxDeltaPerTurn + 1e-9,
      );
    }
    expect(state.emotion.trust).toBeLessThanOrEqual(alex.stateDynamics.bounds.trust[1]);
    let hostile = initialState(alex);
    for (let i = 0; i < 30; i++)
      hostile = updateState(
        hostile,
        analyseUtterance("Calm down, that's ridiculous. You should just delegate."),
        alex,
        `y${i}`,
      );
    expect(hostile.emotion.trust).toBeGreaterThanOrEqual(alex.stateDynamics.bounds.trust[0]);
    expect(hostile.emotion.trust).toBeLessThan(initialState(alex).emotion.trust);
  });

  it("does not open up instantly after a single supportive phrase", () => {
    const s = updateState(
      initialState(alex),
      analyseUtterance("It sounds like this is really hard."),
      alex,
      "one",
    );
    const { eligible } = partitionDisclosures(s, alex, "what happened before?");
    expect(eligible.some((d) => d.tier === "rapport" || d.tier === "withheld")).toBe(false);
  });
});

describe("offline mock simulator", () => {
  it("reveals initial information first and keeps withheld content undisclosed early", async () => {
    const { state, replies } = await converse(leah, ["Hi Leah, what brings you here today?"]);
    expect(replies[0]).toContain("exams");
    expect(state.disclosed).toEqual(["exam-worry"]);
    const withheld = leah.disclosureMap.filter((d) => d.tier === "withheld").map((d) => d.id);
    expect(state.disclosed.some((id) => withheld.includes(id))).toBe(false);
  });

  it("discloses progressively with supportive exploration", async () => {
    const { state } = await converse(leah, [
      "Hi Leah, I'm Sam. We have about 20 minutes and what you share is confidential. What brings you here today?",
      "It sounds like the exams have been weighing on you. How has your sleep been?",
      "That sounds exhausting. What goes through your mind when you lie awake?",
      "It makes sense that you'd feel scared. I wonder if something has happened before?",
      "That must have been frightening. How are things with your friends and course mates?",
    ]);
    expect(state.disclosed.length).toBeGreaterThanOrEqual(4);
    expect(state.disclosed).toContain("automatic-thoughts");
    expect(state.emotion.trust).toBeGreaterThan(initialState(leah).emotion.trust);
  });

  it("responds plausibly to unhelpful approaches without disclosing", async () => {
    const { state, replies } = await converse(leah, [
      "Hi.",
      "That's silly, everyone gets stressed about exams.",
    ]);
    expect(leah.mockDialogue.defensive).toContain(replies[1]);
    expect(state.emotion.trust).toBeLessThan(initialState(leah).emotion.trust);
  });

  it("is deterministic for a session seed and never invents content", async () => {
    const lines = ["Hello, how are you?", "What's been happening?", "It sounds hard. How's work?"];
    const a = await converse(alex, lines, "seed1");
    const b = await converse(alex, lines, "seed1");
    expect(a.replies).toEqual(b.replies);
    const r = alex.rupture;
    const allowed = [
      ...Object.values(alex.mockDialogue).flat(),
      ...alex.disclosureMap.map((d) => d.content),
      ...Object.values(r.warningLines).flat(),
      ...r.exitLines,
      ...r.repairResponses,
      ...Object.values(alex.nonverbalCues)
        .flat()
        .map((c) => `[${c}]`),
    ];
    for (const reply of a.replies) {
      let rest = reply;
      for (const piece of allowed.sort((x, y) => y.length - x.length))
        rest = rest.split(piece).join("");
      expect(rest.trim()).toBe("");
    }
  });

  it("stays a fictional client when asked if it is real", async () => {
    const { replies } = await converse(leah, ["Are you a real person?"]);
    expect(replies[0]).toMatch(/fictional client/i);
  });
});

describe("LLM simulator adapter", () => {
  const fake = (text: string): TextProvider => ({
    id: "fake",
    model: "m",
    complete: async () => ({ text, usage: { inputTokens: 10, outputTokens: 5 } }),
  });

  it("uses the provider's wording but only accepts disclosures the state allowed", async () => {
    const r = await generateClientTurn({
      config: leah,
      state: initialState(leah),
      history: [],
      studentText: "What brings you here?",
      seed: "x",
      provider: fake(
        JSON.stringify({
          reply: "Mostly exams, I think.",
          disclosedIds: ["exam-worry", "not-a-real-id"],
        }),
      ),
    });
    expect(r.reply).toBe("Mostly exams, I think.");
    expect(r.state.disclosed).toEqual(["exam-worry"]);
    expect(r.provider).toBe("fake");
  });

  it("tolerates plain-text responses and errors on empty ones", async () => {
    const r = await generateClientTurn({
      config: leah,
      state: initialState(leah),
      history: [],
      studentText: "Hi",
      seed: "x",
      provider: fake("Hi. Sorry, I'm a bit nervous."),
    });
    expect(r.reply).toBe("Hi. Sorry, I'm a bit nervous.");
    await expect(
      generateClientTurn({
        config: leah,
        state: initialState(leah),
        history: [],
        studentText: "Hi",
        seed: "x",
        provider: fake(""),
      }),
    ).rejects.toThrow();
  });

  it("builds a bounded prompt that hides locked disclosure content", async () => {
    let captured = "";
    let messageCount = 0;
    const p: TextProvider = {
      id: "cap",
      model: "m",
      complete: async (req) => {
        captured = req.system;
        messageCount = req.messages.length;
        return {
          text: '{"reply":"ok","disclosedIds":[]}',
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      },
    };
    const history = Array.from({ length: 80 }, (_, i) => ({
      speaker: (i % 2 ? "CLIENT" : "STUDENT") as "STUDENT" | "CLIENT",
      content: `m${i}`,
    }));
    await generateClientTurn({
      config: leah,
      state: initialState(leah) as SimulationState,
      history,
      studentText: "Hi",
      seed: "x",
      provider: p,
    });
    const withheld = leah.disclosureMap.find((d) => d.tier === "withheld")!;
    expect(captured).not.toContain(withheld.content);
    expect(captured).toContain("Never grade, coach");
    expect(messageCount).toBeLessThanOrEqual(24);
  });
});

describe("rupture and repair", () => {
  const ruth = loadScenario("complicated-picture");
  const hostile = [
    "You should just make a list.",
    "Calm down, it's not a big deal.",
    "Everyone goes through this, at least you have savings.",
    "You need to stop complaining and get on with it.",
    "Just try to relax.",
    "Pull yourself together.",
  ];

  it("escalates through warning signs before the client walks out (never on a single remark)", async () => {
    const { state } = await converse(alex, hostile);
    const stances = state.timeline.map((t) => t.stance);
    expect(stances.at(-1)).toBe("left");
    // A final warning ("leaving") always comes immediately before walking out.
    expect(stances.at(-2)).toBe("leaving");
    expect(stances.indexOf("left")).toBeGreaterThan(stances.indexOf("uneasy"));
  });

  it("lets the student repair the relationship from the brink", async () => {
    const { state, replies } = await converse(alex, [
      ...hostile.slice(0, 3),
      "I'm sorry, that came out wrong. It sounds like I've been lecturing you.",
      "What would make this hour worth your time?",
    ]);
    expect(state.stance).not.toBe("left");
    expect(state.timeline.some((t) => t.repaired)).toBe(true);
    expect(alex.rupture.repairResponses.some((r) => replies[3]!.includes(r))).toBe(true);
  });

  it("never walks out in scenarios with walk-out turned off", async () => {
    const { state } = await converse(leah, [...hostile, ...hostile]);
    expect(leah.rupture.tolerance).toBe("off");
    expect(state.timeline.some((t) => t.stance === "leaving" || t.stance === "left")).toBe(false);
  });

  it("supportive conversations never become strained", async () => {
    const { state } = await converse(ruth, [
      "Hello Ruth, welcome. What brings you here today?",
      "It sounds like there's a lot going on at once.",
      "That must be exhausting. How have you been coping?",
      "So you're juggling your mum's care and the redundancy. Does that fit?",
      "What would feel most useful to focus on today?",
    ]);
    expect(state.timeline.every((t) => t.stance === "settled")).toBe(true);
  });

  it("an apology isn't mistaken for empathy, and 'sorry to hear' isn't a repair", () => {
    expect(analyseUtterance("I'm sorry, that came out wrong.").features.repair).toBe(true);
    expect(analyseUtterance("Have I upset you?").features.repair).toBe(true);
    expect(analyseUtterance("I'm sorry to hear that.").features.repair).toBe(false);
  });

  it("instructs an AI client to exit, or to give a final warning, according to engine state", async () => {
    let captured = "";
    const p: TextProvider = {
      id: "cap",
      model: "m",
      complete: async (req) => {
        captured = req.system;
        return {
          text: '{"reply":"[stands up] I am done.","disclosedIds":[]}',
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      },
    };
    const brink = { ...initialState(alex), frustration: 0.9, stance: "leaving" as const };
    const r = await generateClientTurn({
      config: alex,
      state: brink,
      history: [],
      studentText: "Calm down.",
      seed: "x",
      provider: p,
    });
    expect(r.state.stance).toBe("left");
    expect(captured).toContain("END THE SESSION NOW");
    expect(captured).toContain("never insult, threaten");
  });
});
