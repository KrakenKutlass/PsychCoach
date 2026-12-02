import type { Metadata } from "next";
import { Notice } from "@/components/ui";
import { NO_REAL_CLIENT_DATA_NOTICE, TRAINING_DISCLAIMER } from "@psycoach/shared";

export const metadata: Metadata = { title: "Privacy & AI disclosure" };

export default function PrivacyPage() {
  const days = process.env.TRANSCRIPT_RETENTION_DAYS ?? "180";
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-serif text-4xl font-semibold tracking-tight">
        Privacy notice &amp; AI disclosure
      </h1>
      <Notice
        tone="warning"
        title="Draft placeholder — requires review before launch"
        className="mt-6"
      >
        This notice describes how the software is built. It has not been reviewed by a lawyer or
        data-protection professional and must be completed (controller identity, lawful bases,
        processors, international transfers, contact details) before public launch.
      </Notice>
      <div className="mt-8 space-y-8 leading-relaxed text-ink-700">
        <section>
          <h2 className="mb-2 text-xl font-semibold">What PsychCoach is</h2>
          <p>{TRAINING_DISCLAIMER}</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">What we store</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Account details: email address, display name, a password hash (never the password
              itself) and an 18+ confirmation.
            </li>
            <li>
              Practice sessions: which fictional scenario, timings, the text transcript and your
              feedback report.
            </li>
            <li>
              Usage counts (sessions, voice seconds, AI token counts) to enforce plan allowances.
              These contain no conversation content.
            </li>
            <li>
              Subscription status from our payment provider. We never see or store card details.
            </li>
          </ul>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">What we don&apos;t store</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Raw audio from voice sessions. Audio is streamed to the voice provider for real-time
              processing and is not recorded by PsychCoach.
            </li>
            <li>Real client information. {NO_REAL_CLIENT_DATA_NOTICE}</li>
          </ul>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">AI and third-party providers</h2>
          <p>
            When an AI provider is configured, your messages in a practice session are sent to that
            provider (for example OpenAI or Anthropic, or a model hosted on the operator&apos;s own
            network) to generate the fictional client&apos;s replies and your feedback. Voice
            practice streams microphone audio to the configured realtime voice provider. Provider
            names, data-processing terms and regions must be listed here before launch. Without a
            provider, PsychCoach runs an offline rule-based demo simulator and nothing leaves the
            server.
          </p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Retention and your controls</h2>
          <p>
            Transcripts and reports are deleted automatically after {days} days by default. You can
            choose a shorter period, delete any session, delete all sessions, export your data, or
            delete your account (which removes all associated records) from Settings.
          </p>
        </section>
      </div>
    </article>
  );
}
