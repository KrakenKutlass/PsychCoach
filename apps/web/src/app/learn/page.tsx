import type { Metadata } from "next";
import Link from "next/link";
import { Clock } from "lucide-react";
import { LEARN_ARTICLES } from "@psycoach/shared";
import { Badge, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Learning centre" };

export default function LearnPage() {
  return (
    <>
      <PageHeader
        eyebrow="Learning centre"
        title="Foundations for practice"
        description="Short, original introductions to core counselling skills, with further reading."
      />
      <Notice tone="demo" className="mb-8" title="Sample educational content">
        These articles are introductory summaries written for PsychCoach. They are not accredited
        course material and don&apos;t replace your programme&apos;s teaching or supervision.
      </Notice>
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {LEARN_ARTICLES.map((a) => (
          <li key={a.slug}>
            <Link
              href={`/learn/${a.slug}`}
              className="flex h-full flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-soft transition hover:border-lavender-400"
            >
              <h2 className="font-serif text-lg font-semibold">{a.title}</h2>
              <p className="mt-2 flex-1 text-sm text-ink-700">{a.summary}</p>
              <Badge tone="neutral" className="mt-4 self-start">
                <Clock aria-hidden className="size-3" /> {a.readingMinutes} min read
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
