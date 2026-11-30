import { Logo } from "@/components/brand";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="absolute -right-32 top-1/3 size-96 rounded-full bg-lavender-500/20 blur-3xl"
        />
        <Logo tone="light" />
        <div className="relative max-w-md">
          <p className="font-serif text-3xl leading-snug text-white">
            “Practice is where you learn what you actually say, not what you meant to say.”
          </p>
          <p className="mt-6 text-sm text-slate-400">{TRAINING_DISCLAIMER}</p>
        </div>
      </aside>
      <main id="main" className="flex flex-col px-4 py-10 sm:px-8">
        <div className="mb-10 lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          {children}
        </div>
      </main>
    </div>
  );
}
