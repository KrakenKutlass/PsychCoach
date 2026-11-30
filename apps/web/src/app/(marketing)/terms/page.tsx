import type { Metadata } from "next";
import { Notice } from "@/components/ui";
import { CRISIS_SIGNPOST, TRAINING_DISCLAIMER } from "@psycoach/shared";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-serif text-4xl font-semibold tracking-tight">Terms of use</h1>
      <Notice tone="warning" title="Draft placeholder — requires legal review" className="mt-6">
        These summary terms are a placeholder for the product team and legal advisers to complete.
      </Notice>
      <div className="mt-8 space-y-4 leading-relaxed text-ink-700">
        <p>{TRAINING_DISCLAIMER}</p>
        <p>You must be 18 or over to create an account.</p>
        <p>
          You agree not to enter information about real clients, patients or other identifiable
          people.
        </p>
        <p>
          AI-generated content may be inaccurate. Feedback is educational reflection only and is not
          clinical advice.
        </p>
        <p>{CRISIS_SIGNPOST}</p>
      </div>
    </article>
  );
}
