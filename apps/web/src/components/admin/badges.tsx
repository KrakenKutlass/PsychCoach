import { PLAN_SOURCE_LABELS, type PlanSource } from "@psycoach/shared";
import { Badge } from "../ui";

export function PlanBadge({ plan, source }: { plan: string; source: PlanSource }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={plan === "premium" ? "lavender" : "neutral"}>
        {plan === "premium" ? "Premium" : "Free"}
      </Badge>
      {source !== "none" && (
        <span className="text-xs text-ink-500">{PLAN_SOURCE_LABELS[source]}</span>
      )}
    </span>
  );
}

export function AccountBadges({ isGuest, suspended }: { isGuest: boolean; suspended: boolean }) {
  return (
    <>
      {isGuest && <Badge tone="blue">Guest</Badge>}
      {suspended && <Badge tone="rose">Suspended</Badge>}
    </>
  );
}
