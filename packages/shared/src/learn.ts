/**
 * Sample learning-centre content. Summaries are original educational overviews written for
 * PsyCoach; they are introductory and are not a substitute for accredited course material.
 * Further reading lists well-known published works; check editions with your institution.
 */
export interface LearnArticle {
  slug: string;
  title: string;
  summary: string;
  readingMinutes: number;
  sections: { heading: string; body: string[] }[];
  tryThis: string[];
  furtherReading: string[];
}

export const LEARN_ARTICLES: LearnArticle[] = [
  {
    slug: "active-listening",
    title: "Active listening",
    summary: "Attending closely to what is said, and how, then showing that you have heard it.",
    readingMinutes: 4,
    sections: [
      {
        heading: "What it involves",
        body: [
          "Active listening is more than staying quiet while someone talks. It combines attention to content (what happened), feeling (how it was experienced) and meaning (why it matters to this person).",
          "In a text or voice simulation, much of your listening is shown through what you say next: whether your response picks up the client's own words, notices what they emphasised, and leaves room for them to continue.",
        ],
      },
      {
        heading: "Common skills",
        body: [
          "Paraphrasing restates the essence of what was said in your own words. Reflecting feelings names the emotion you sense, tentatively. Summarising pulls several threads together and checks your understanding.",
          "Minimal encouragers (\"mm\", \"go on\") and well-placed silence can be as valuable as longer interventions.",
        ],
      },
      {
        heading: "Pitfalls to notice",
        body: [
          "Planning your next question while the client is still speaking, moving to solutions too quickly, and reflecting so often that it feels mechanical are all common in early practice.",
        ],
      },
    ],
    tryThis: [
      "In your next session, use at least one paraphrase before asking a new question.",
      "Afterwards, find a moment in the transcript where the client offered something you did not pick up.",
    ],
    furtherReading: [
      "Egan, G. The Skilled Helper: A Client-Centred Approach. Cengage Learning (multiple editions).",
    ],
  },
  {
    slug: "empathy-and-validation",
    title: "Empathy and validation",
    summary: "Communicating an understanding of the client's experience from their point of view.",
    readingMinutes: 4,
    sections: [
      {
        heading: "Empathy",
        body: [
          "Empathy is the attempt to understand another person's experience as if from the inside, while remembering it is not your own. What matters in practice is whether that understanding is communicated and checked with the client.",
          "Tentative phrasing (\"It sounds as though...\", \"I wonder if...\") invites correction, which keeps the focus on the client's experience rather than your assumptions.",
        ],
      },
      {
        heading: "Validation",
        body: [
          "Validation acknowledges that a reaction makes sense given the person's circumstances. It does not require agreeing with every interpretation the client holds.",
          "Rushing to reassure (\"Don't worry, everyone feels that way\") can unintentionally minimise an experience. Acknowledging it first often helps more.",
        ],
      },
    ],
    tryThis: [
      "Practise naming a feeling tentatively and then asking whether you have understood it correctly.",
      "Notice whether your reassurance follows, rather than replaces, acknowledgement.",
    ],
    furtherReading: [
      "Rogers, C. R. (1957). The necessary and sufficient conditions of therapeutic personality change. Journal of Consulting Psychology, 21(2), 95–103.",
    ],
  },
  {
    slug: "open-questions",
    title: "Open questions",
    summary: "Questions that invite description and exploration rather than a yes/no answer.",
    readingMinutes: 3,
    sections: [
      {
        heading: "Open and closed questions",
        body: [
          "Open questions (\"What has that been like for you?\", \"How did you come to that view?\") invite the client to lead. Closed questions (\"Did you sleep last night?\") gather specific information and have a legitimate place, for example when clarifying facts.",
          "Neither is good or bad in itself. The skill lies in choosing deliberately and noticing the effect on the conversation.",
        ],
      },
      {
        heading: "Watch for",
        body: [
          "Stacked questions (several at once) can leave a client unsure which to answer. \"Why\" questions can sometimes sound like a demand for justification, so many practitioners prefer \"what\" or \"how\".",
        ],
      },
    ],
    tryThis: [
      "Rephrase three closed questions from a past transcript as open questions.",
      "Ask one question at a time and allow the client space to answer.",
    ],
    furtherReading: [
      "Miller, W. R., & Rollnick, S. (2013). Motivational Interviewing: Helping People Change (3rd ed.). Guilford Press.",
    ],
  },
  {
    slug: "introduction-to-cbt",
    title: "Introduction to CBT",
    summary: "A brief overview of the cognitive behavioural model and collaborative exploration of thoughts.",
    readingMinutes: 5,
    sections: [
      {
        heading: "The basic model",
        body: [
          "Cognitive behavioural approaches explore how situations, thoughts, emotions, physical sensations and behaviours interact. A common teaching idea is that it is often our interpretation of an event, not only the event itself, that shapes how we feel and act.",
          "Automatic thoughts are quick, often unexamined appraisals. Underlying beliefs are broader assumptions about the self, others or the world.",
        ],
      },
      {
        heading: "Collaboration",
        body: [
          "CBT is typically described as collaborative: client and practitioner explore thoughts together, often through guided discovery and curious questioning, rather than the practitioner telling the client their thinking is wrong.",
          "In an early session, understanding the client's experience and building a working alliance usually comes before structured techniques.",
        ],
      },
    ],
    tryThis: [
      "In a CBT-informed scenario, ask about what went through the client's mind in a specific recent moment.",
      "Avoid labelling a thought as irrational; explore it with the client instead.",
    ],
    furtherReading: [
      "Beck, J. S. (2020). Cognitive Behavior Therapy: Basics and Beyond (3rd ed.). Guilford Press.",
    ],
  },
  {
    slug: "person-centred-principles",
    title: "Person-centred principles",
    summary: "Empathy, unconditional positive regard and congruence as conditions for change.",
    readingMinutes: 4,
    sections: [
      {
        heading: "Core conditions",
        body: [
          "The person-centred approach, associated with Carl Rogers, emphasises the client as the expert on their own experience. Practitioners aim to offer empathic understanding, unconditional positive regard (non-judgemental warmth) and congruence (genuineness).",
          "Rather than directing the session, the practitioner follows the client's lead and trusts their capacity for growth.",
        ],
      },
      {
        heading: "In practice",
        body: [
          "Reflections tend to be used more than questions, and advice is generally avoided. Students sometimes find this uncomfortable at first because it can feel as though they are not 'doing' enough.",
        ],
      },
    ],
    tryThis: [
      "Try a stretch of three responses that contain no questions, only reflections.",
      "Notice any urge to fix or advise, and what happens if you stay with the client's feelings instead.",
    ],
    furtherReading: [
      "Mearns, D., Thorne, B., & McLeod, J. (2013). Person-Centred Counselling in Action (4th ed.). Sage.",
      "Rogers, C. R. (1957). The necessary and sufficient conditions of therapeutic personality change. Journal of Consulting Psychology, 21(2), 95–103.",
    ],
  },
  {
    slug: "reflective-practice",
    title: "Reflective practice",
    summary: "Learning from experience by examining what happened, what you felt and what you might try next.",
    readingMinutes: 3,
    sections: [
      {
        heading: "Why reflect",
        body: [
          "Reflective practice turns experience into learning. Rather than asking \"Did I do it right?\", it asks \"What happened, what did I notice in myself, and what might I try differently?\"",
          "Structured models, such as Gibbs' reflective cycle, offer prompts for description, feelings, evaluation, analysis, conclusion and action planning.",
        ],
      },
      {
        heading: "Using PsyCoach feedback",
        body: [
          "Treat the automated feedback as one perspective to reflect on, not a verdict. Compare it with your own recollection, and bring questions to your tutor or supervisor.",
        ],
      },
    ],
    tryThis: [
      "After each session, write three sentences: what you noticed, what surprised you and one thing to try next time.",
    ],
    furtherReading: [
      "Schön, D. A. (1983). The Reflective Practitioner: How Professionals Think in Action. Basic Books.",
      "Gibbs, G. (1988). Learning by Doing: A Guide to Teaching and Learning Methods. Further Education Unit, Oxford Polytechnic.",
    ],
  },
  {
    slug: "boundaries-and-ethics",
    title: "Boundaries and ethical awareness",
    summary: "Professional limits, scope of practice, confidentiality and knowing when to refer.",
    readingMinutes: 4,
    sections: [
      {
        heading: "Boundaries",
        body: [
          "Boundaries describe the professional frame of the helping relationship: time, role, confidentiality and its limits, and appropriate use of self-disclosure. They protect both client and practitioner.",
          "Contracting at the start of a session (who you are, how long you have, what confidentiality means) is a common way to establish the frame.",
        ],
      },
      {
        heading: "Scope and referral",
        body: [
          "Recognising the limits of your competence and role, and knowing when to suggest other sources of support, is part of ethical practice. Professional bodies publish ethical frameworks that set out these expectations; follow the one relevant to your course and country.",
        ],
      },
      {
        heading: "In this simulator",
        body: [
          "PsyCoach scenarios are fictional and exclude crisis presentations in this MVP. In real practice, risk assessment and crisis procedures must follow your placement's policy and your supervisor's guidance.",
        ],
      },
    ],
    tryThis: [
      "Open your next session with a brief, natural contract about time and confidentiality.",
      "Notice moments where a referral or wider support might be worth exploring with the client.",
    ],
    furtherReading: [
      "British Association for Counselling and Psychotherapy (BACP). Ethical Framework for the Counselling Professions. BACP (current edition).",
    ],
  },
];
