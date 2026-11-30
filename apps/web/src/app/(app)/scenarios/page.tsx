import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { ScenarioFiltersSchema, listIssueTags } from "@psycoach/shared";
import { AppShell } from "@/components/app/app-shell";
import { EmptyState, PageHeader } from "@/components/ui";
import { ScenarioCard } from "@/components/scenarios/scenario-card";
import { ScenarioFilters } from "@/components/scenarios/filters";
import { requirePageUser } from "@/server/auth-helpers";
import { getEntitlements } from "@/server/entitlements";
import { listPublishedScenarios, listScenarioDTOs } from "@/server/scenarios";

export const metadata: Metadata = { title: "Scenarios" };
export const dynamic = "force-dynamic";

export default async function ScenariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePageUser("/scenarios");
  const raw = await searchParams;
  const parsed = ScenarioFiltersSchema.safeParse(
    Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "string" && v !== "")),
  );
  const filters = parsed.success ? parsed.data : {};
  const ent = await getEntitlements(user.id);
  const [scenarios, all] = await Promise.all([
    listScenarioDTOs(filters, ent.limits),
    listPublishedScenarios(),
  ]);
  return (
    <AppShell user={user}>
      <PageHeader
        eyebrow="Scenario library"
        title="Choose a fictional client"
        description="Every scenario is fictional and features an adult client. Filter by approach, difficulty or what you want to practise."
      />
      <Suspense>
        <ScenarioFilters issues={listIssueTags(all.map((s) => s.config))} />
      </Suspense>
      <p className="mb-4 text-sm text-ink-500" aria-live="polite">
        {scenarios.length} scenario{scenarios.length === 1 ? "" : "s"}
      </p>
      {scenarios.length === 0 ? (
        <EmptyState icon={<SearchX className="size-8" />} title="No scenarios match these filters">
          Try removing a filter.
        </EmptyState>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {scenarios.map((s) => (
            <ScenarioCard key={s.id} s={s} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
