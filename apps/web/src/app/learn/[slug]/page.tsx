import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LEARN_ARTICLES } from "@psycoach/shared";
import { Card } from "@/components/ui";

export function generateStaticParams() {
  return LEARN_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: LEARN_ARTICLES.find((a) => a.slug === slug)?.title ?? "Learning centre" };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = LEARN_ARTICLES.find((x) => x.slug === slug);
  if (!a) notFound();
  return (
    <article className="mx-auto max-w-3xl">
      <Link
        href="/learn"
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft aria-hidden className="size-4" /> Learning centre
      </Link>
      <p className="text-sm font-medium text-lavender-600">
        Sample educational content · {a.readingMinutes} min read
      </p>
      <h1 className="mt-1 font-serif text-4xl font-semibold tracking-tight">{a.title}</h1>
      <p className="mt-3 text-lg text-ink-500">{a.summary}</p>
      <div className="mt-8 space-y-8 text-[17px] leading-relaxed text-ink-700">
        {a.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="mb-2 font-serif text-2xl font-semibold text-ink-900">{s.heading}</h2>
            {s.body.map((p) => (
              <p key={p.slice(0, 40)} className="mb-3">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
      <Card className="mt-10 bg-lavender-100/40">
        <h2 className="font-semibold">Try this in your next session</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">
          {a.tryThis.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </Card>
      <section className="mt-8">
        <h2 className="font-semibold">Further reading</h2>
        <ul className="mt-2 space-y-1 text-sm text-ink-700">
          {a.furtherReading.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
    </article>
  );
}
