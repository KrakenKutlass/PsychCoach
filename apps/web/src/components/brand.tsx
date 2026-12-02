import Link from "next/link";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";
import { brandMarkSvg, markPalettes } from "@psycoach/ui";

/**
 * The PsychCoach mark (two people forming an infinity loop, with a speech bubble).
 * `surface` is the background it sits on. The SVG comes from @psycoach/ui, the single source for
 * the logo and all generated icons, and is a static trusted string.
 */
export function LogoMark({
  className = "size-10",
  surface = "light",
  bubble = true,
}: {
  className?: string;
  surface?: "light" | "dark";
  bubble?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 [&>svg]:size-full ${className}`}
      dangerouslySetInnerHTML={{ __html: brandMarkSvg(markPalettes[surface], { bubble }) }}
    />
  );
}

export function Logo({ href = "/", tone = "dark" }: { href?: string; tone?: "dark" | "light" }) {
  // tone = text colour: "light" text is used on navy surfaces.
  const onNavy = tone === "light";
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-lg"
      aria-label="PsychCoach home"
    >
      <LogoMark surface={onNavy ? "dark" : "light"} />
      <span
        className={`font-serif text-xl font-semibold tracking-tight ${onNavy ? "text-white" : "text-ink-900"}`}
      >
        Psych<span className={onNavy ? "text-teal-500" : "text-teal-600"}>Coach</span>
      </span>
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-sand-200 bg-sand-100/60">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-ink-500 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-md">{TRAINING_DISCLAIMER}</p>
        </div>
        <nav aria-label="Product" className="flex flex-col gap-2">
          <Link href="/pricing" className="hover:text-ink-900">
            Pricing
          </Link>
          <Link href="/learn" className="hover:text-ink-900">
            Learning centre
          </Link>
          <Link href="/login" className="hover:text-ink-900">
            Sign in
          </Link>
        </nav>
        <nav aria-label="Legal" className="flex flex-col gap-2">
          <Link href="/privacy" className="hover:text-ink-900">
            Privacy &amp; AI disclosure
          </Link>
          <Link href="/terms" className="hover:text-ink-900">
            Terms of use
          </Link>
        </nav>
      </div>
    </footer>
  );
}
