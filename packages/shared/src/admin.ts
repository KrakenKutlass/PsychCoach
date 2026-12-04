import { z } from "zod";

/**
 * Admin panel contract. The admin panel is served only by a container started with
 * APP_MODE=admin and is intended for the local network; the public web app returns 404 for it.
 */

export const AdminLoginRequest = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(500),
});

const note = z.string().trim().max(500).optional();

export const AdminSetPlanRequest = z.object({
  plan: z.enum(["free", "premium"]),
  /** ISO date-time, or null for no expiry. Must be in the future. */
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  note,
});

export const AdminNoteRequest = z.object({ note });

export const AdminSuspendRequest = z.object({
  reason: z.string().trim().min(1, "Give a reason for the suspension.").max(500),
});

export const AdminSetPasswordRequest = z.object({
  password: z
    .string()
    .min(10, "Passwords must be at least 10 characters.")
    .max(128, "Passwords must be at most 128 characters."),
  note,
});

export const AdminDeleteUserRequest = z.object({
  /** Must match the user's email exactly (case-insensitive), as a typed confirmation. */
  confirmEmail: z.string().trim().min(1).max(320),
  note,
});

/** null = reset that setting to the scenario file's default. Omitted = leave unchanged. */
export const AdminScenarioSettingsRequest = z.object({
  accessTier: z.enum(["free", "premium"]).nullable().optional(),
  visible: z.boolean().nullable().optional(),
  voiceEnabled: z.boolean().nullable().optional(),
  guidedEnabled: z.boolean().nullable().optional(),
  ruptureTolerance: z.enum(["off", "high", "medium", "low"]).nullable().optional(),
  feedbackEnabled: z.boolean().nullable().optional(),
  note,
});

export const AdminPlanVoiceRequest = z.object({
  free: z.boolean(),
  premium: z.boolean(),
  note,
});

/** Admin wording for scenario access tiers. */
export const ACCESS_TIER_LABELS = {
  free: "Trial (Free plan)",
  premium: "Member (Premium)",
} as const;

export const RUPTURE_TOLERANCE_LABELS = {
  off: "Off (never walks out)",
  high: "Easy-going",
  medium: "Moderate",
  low: "Short-fused",
} as const;

export const ADMIN_USER_FILTERS = ["all", "registered", "guests", "premium", "suspended"] as const;
export type AdminUserFilter = (typeof ADMIN_USER_FILTERS)[number];

/** Where a user's effective plan comes from, in priority order. */
export type PlanSource = "admin" | "complimentary-env" | "stripe" | "manual" | "none";

export const PLAN_SOURCE_LABELS: Record<PlanSource, string> = {
  admin: "Admin override",
  "complimentary-env": "Complimentary (env list)",
  stripe: "Stripe subscription",
  manual: "Database record",
  none: "No subscription",
};

export const ADMIN_ACTION_LABELS: Record<string, string> = {
  "admin.login": "Admin signed in",
  "admin.login_failed": "Failed admin sign-in",
  "plan.override_set": "Plan override set",
  "plan.override_cleared": "Plan override removed",
  "subscription.cancelled": "Stripe subscription cancelled",
  "user.suspended": "User suspended",
  "user.reactivated": "User reactivated",
  "user.password_set": "Temporary password set",
  "user.deleted": "User deleted",
  "scenario.settings_updated": "Scenario settings changed",
  "plan.voice_updated": "Plan voice settings changed",
};
