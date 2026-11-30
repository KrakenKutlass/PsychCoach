import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center px-4 text-center"
    >
      <p className="text-sm font-medium text-lavender-600">404</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-ink-500">
        It may have been deleted, or you may not have access to it.
      </p>
      <LinkButton href="/dashboard" className="mt-6">
        Go to dashboard
      </LinkButton>
    </main>
  );
}
