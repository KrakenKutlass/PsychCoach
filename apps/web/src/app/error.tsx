"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center px-4 text-center"
    >
      <h1 className="font-serif text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-2 max-w-md text-ink-500">
        Please try again. If you were in a practice session, your messages up to this point are
        saved.
      </p>
      <Button onClick={reset} className="mt-6">
        Try again
      </Button>
    </main>
  );
}
