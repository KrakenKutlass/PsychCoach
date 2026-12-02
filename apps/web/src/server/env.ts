import "server-only";
import { z } from "zod";
import { resolvePlanLimits } from "@psycoach/shared";

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const optionalUrl = optional.pipe(z.string().url().optional());
const optionalInt = optional.pipe(
  z
    .string()
    .regex(/^\d+$/, "must be a whole number of milliseconds")
    .transform(Number)
    .pipe(z.number().int().min(1000).max(1_800_000))
    .optional(),
);
const optionalBool = optional.transform((v) =>
  v === undefined ? undefined : !["false", "0", "no", "off"].includes(v.toLowerCase()),
);

const optionalJsonObject = optional.transform((v, ctx) => {
  if (v === undefined) return undefined;
  try {
    const parsed = JSON.parse(v);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return parsed as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  ctx.addIssue({ code: "custom", message: "must be a JSON object" });
  return z.NEVER;
});

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_TRUSTED_ORIGINS: optional,
  RATE_LIMIT_DISABLED: optional,
  /** "Continue as guest" sign-in. On unless set to "false". */
  GUEST_ACCESS_ENABLED: optional,
  GUEST_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(7),

  AI_TEXT_PROVIDER: optional,
  AI_TEXT_API_KEY: optional,
  AI_TEXT_MODEL: optional,
  /** OpenAI-compatible base URL, e.g. http://192.168.1.50:11434/v1 for Ollama on the LAN. */
  AI_TEXT_BASE_URL: optionalUrl,
  AI_TEXT_TIMEOUT_MS: optionalInt,
  AI_TEXT_JSON_MODE: optionalBool,
  /** JSON object merged into each request, e.g. {"chat_template_kwargs":{"enable_thinking":false}} */
  AI_TEXT_EXTRA_BODY: optionalJsonObject,
  AI_ASSESSMENT_PROVIDER: optional,
  AI_ASSESSMENT_API_KEY: optional,
  AI_ASSESSMENT_MODEL: optional,
  AI_ASSESSMENT_BASE_URL: optionalUrl,
  AI_ASSESSMENT_TIMEOUT_MS: optionalInt,
  AI_ASSESSMENT_JSON_MODE: optionalBool,
  AI_ASSESSMENT_EXTRA_BODY: optionalJsonObject,
  AI_VOICE_PROVIDER: optional,
  AI_VOICE_API_KEY: optional,
  AI_VOICE_MODEL: optional,
  AI_VOICE_NAME: optional,

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  STRIPE_PRICE_PREMIUM_MONTHLY: optional,
  PREMIUM_PRICE_DISPLAY: optional,

  TRANSCRIPT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),
  TRANSCRIPT_RETENTION_MAX_DAYS: z.coerce.number().int().min(1).max(3650).default(365),

  /** Comma-separated emails that get Premium free of charge (applied on deploy and at sign-up). */
  COMPLIMENTARY_PREMIUM_EMAILS: optional,
  SMTP_URL: optional,
  EMAIL_FROM: optional,
});

export type ServerEnv = z.infer<typeof EnvSchema>;

let cached: ServerEnv | null = null;

/** Lazily parsed so `next build` does not require runtime secrets. */
export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid server environment configuration: ${fields}`);
  }
  cached = parsed.data;
  return cached;
}

export function planLimits() {
  return resolvePlanLimits(process.env);
}

export function isStripeConfigured() {
  const e = env();
  return !!(e.STRIPE_SECRET_KEY && e.STRIPE_PRICE_PREMIUM_MONTHLY);
}
