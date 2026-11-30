export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds) return "—";
  const m = Math.round(seconds / 60);
  if (m < 1) return "< 1 min";
  return `${m} min`;
}

export const DIFFICULTY_LABEL = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;
export const DIFFICULTY_TONE = {
  beginner: "teal",
  intermediate: "blue",
  advanced: "lavender",
} as const;

export const STATUS_LABEL = {
  ACTIVE: "In progress",
  COMPLETED: "Completed",
  ABANDONED: "Ended",
} as const;
