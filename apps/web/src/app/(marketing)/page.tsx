import {
  ArrowRight,
  BookOpenCheck,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Mic,
  FileText,
} from "lucide-react";
import { DIMENSION_LABELS, ASSESSMENT_DIMENSION_KEYS } from "@psycoach/shared";
import { Badge, ClientAvatar, LinkButton } from "@/components/ui";

export default function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -top-40 size-[36rem] rounded-full bg-lavender-500/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-48 -left-24 size-[28rem] rounded-full bg-teal-500/15 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Badge tone="lavender" className="mb-5 border-white/10 bg-white/10 text-lavender-100">
              For psychotherapy &amp; counselling students
            </Badge>
            <h1 className="font-serif text-4xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
              Practise the conversation before it matters.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-400">
              Rehearse therapeutic skills with fictional AI clients, by text or voice, then reflect
              on structured, evidence-linked feedback drawn from your own transcript.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/register" variant="accent" size="lg">
                Start practising free <ArrowRight aria-hidden className="size-4" />
              </LinkButton>
              <LinkButton
                href="/pricing"
                variant="secondary"
                size="lg"
                className="border-white/15 bg-white/5 text-white hover:bg-white/10"
              >
                See plans
              </LinkButton>
            </div>
            <p className="mt-6 max-w-lg text-xs text-slate-400">
              PsychCoach is an educational simulation. It is not therapy, diagnosis, crisis support,
              clinical supervision or a qualification.
            </p>
          </div>

          <figure className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl backdrop-blur sm:p-6">
            <figcaption className="mb-4 flex items-center justify-between text-xs text-slate-400">
              <span>Fictional example conversation</span>
              <Badge tone="navy" className="border-white/10 bg-white/10">
                Simulation
              </Badge>
            </figcaption>
            <div className="space-y-3 text-sm">
              <div className="flex gap-3">
                <ClientAvatar
                  initials="L"
                  hue={205}
                  size="sm"
                  label="Abstract avatar for the fictional client Leah"
                />
                <p className="rounded-2xl rounded-tl-sm bg-white/10 px-4 py-3 text-slate-100">
                  It&apos;s probably silly, but the exams are taking up a lot of my head at the
                  moment.
                </p>
              </div>
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-lavender-500 px-4 py-3 text-white">
                  It doesn&apos;t sound silly. It sounds like it&apos;s been weighing on you.
                  What&apos;s it been like as they get closer?
                </p>
              </div>
              <div className="flex gap-3">
                <ClientAvatar
                  initials="L"
                  hue={205}
                  size="sm"
                  label="Abstract avatar for the fictional client Leah"
                />
                <p className="rounded-2xl rounded-tl-sm bg-white/10 px-4 py-3 text-slate-100">
                  Yeah… that&apos;s exactly it. I lie awake going over everything I haven&apos;t
                  revised.
                </p>
              </div>
            </div>
            <div className="mt-5 rounded-2xl bg-white/[0.06] p-4 text-xs text-slate-300">
              <p className="mb-1 font-semibold text-teal-100">Feedback excerpt</p>
              <p>
                <span className="text-white">Empathy and validation · Developing.</span> You
                acknowledged the client&apos;s worry before asking an open question: “It sounds like
                it&apos;s been weighing on you.”
              </p>
            </div>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20" aria-labelledby="how">
        <h2 id="how" className="font-serif text-3xl font-semibold tracking-tight">
          How a practice session works
        </h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: BookOpenCheck,
              title: "Read the briefing",
              body: "Each fictional client has a background, a presenting difficulty and clear learning objectives.",
            },
            {
              icon: MessagesSquare,
              title: "Hold the conversation",
              body: "Type or speak. The client stays in character and reveals more as trust develops — or doesn't.",
            },
            {
              icon: FileText,
              title: "Reflect on feedback",
              body: "Get supportive, evidence-linked reflections quoting your own words, with alternatives to try next time.",
            },
          ].map((s, i) => (
            <li
              key={s.title}
              className="rounded-2xl border border-sand-200 bg-white p-6 shadow-soft"
            >
              <div className="mb-4 flex items-center gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-lavender-100 text-lavender-600">
                  <s.icon aria-hidden className="size-5" />
                </span>
                <span className="text-sm font-medium text-ink-500">Step {i + 1}</span>
              </div>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-ink-500">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-sand-100/70" aria-labelledby="skills">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-20">
          <div>
            <h2 id="skills" className="font-serif text-3xl font-semibold tracking-tight">
              Skills you can reflect on
            </h2>
            <p className="mt-3 text-ink-500">
              Feedback describes what was observable in your transcript, separates observation from
              interpretation, and says so when there isn&apos;t enough evidence. No single score, no
              league tables.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-sm text-ink-700">
              <span className="inline-flex items-center gap-2">
                <Mic aria-hidden className="size-4 text-teal-600" /> Voice or text
              </span>
              <span className="inline-flex items-center gap-2">
                <Sparkles aria-hidden className="size-4 text-lavender-500" /> CBT-informed,
                person-centred and integrative scenarios
              </span>
            </div>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {ASSESSMENT_DIMENSION_KEYS.map((k) => (
              <li
                key={k}
                className="rounded-xl border border-sand-200 bg-white px-4 py-3 text-sm font-medium"
              >
                {DIMENSION_LABELS[k]}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20" aria-labelledby="safety">
        <div className="grid gap-8 rounded-3xl border border-sand-200 bg-white p-8 shadow-soft md:grid-cols-[auto_1fr] md:p-10">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700">
            <ShieldCheck aria-hidden className="size-6" />
          </span>
          <div>
            <h2 id="safety" className="font-serif text-2xl font-semibold tracking-tight">
              Built with clear boundaries
            </h2>
            <ul className="mt-4 grid gap-3 text-sm text-ink-700 sm:grid-cols-2">
              <li>All clients are fictional adults. No real case material, ever.</li>
              <li>Accounts are for adults aged 18 and over.</li>
              <li>No crisis, self-harm or abuse scenarios in this early release.</li>
              <li>Raw audio is never stored. You control transcript retention and deletion.</li>
              <li>Feedback is educational reflection — not a measure of clinical competence.</li>
              <li>Use alongside, never instead of, your course and supervision.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy-900 p-8 text-white md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-white">
              Start with an introductory scenario today.
            </h2>
            <p className="mt-2 text-slate-400">
              Free to try. Upgrade for the full library and detailed reports.
            </p>
          </div>
          <LinkButton href="/register" variant="accent" size="lg">
            Create your account
          </LinkButton>
        </div>
      </section>
    </>
  );
}
