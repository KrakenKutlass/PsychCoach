import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "./constants";
import { AssessmentReportSchema } from "./assessment";
import {
  AccessTierSchema,
  AgeBandSchema,
  CommunicationStyleSchema,
  DifficultySchema,
  TherapeuticApproachSchema,
} from "./scenario";
import { PlanIdSchema } from "./plans";
import { ClientStanceSchema } from "./scenario";
import { ASSESSMENT_DIMENSION_KEYS, INDICATORS } from "./dimensions";

/* ----------------------------- Requests ----------------------------- */

export const InteractionModeSchema = z.enum(["TEXT", "VOICE"]);
export type InteractionMode = z.infer<typeof InteractionModeSchema>;

export const CreateSessionRequestSchema = z.object({
  scenarioId: z.string().min(1).max(64),
  interactionMode: InteractionModeSchema.default("TEXT"),
  /** The student must acknowledge the training-simulation and privacy reminder. */
  acknowledgedTrainingNotice: z.literal(true),
});
export type CreateSessionRequest = z.input<typeof CreateSessionRequestSchema>;

export const SendMessageRequestSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(MAX_MESSAGE_LENGTH, `Messages are limited to ${MAX_MESSAGE_LENGTH} characters`),
  /** Client-generated idempotency key so retries after network loss do not duplicate messages. */
  clientMessageId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
});
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;

export const VoiceTranscriptRequestSchema = z.object({
  entries: z
    .array(
      z.object({
        speaker: z.enum(["STUDENT", "CLIENT"]),
        content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
        clientMessageId: z
          .string()
          .min(8)
          .max(64)
          .regex(/^[A-Za-z0-9_-]+$/),
      }),
    )
    .min(1)
    .max(20),
});

export const VoiceSessionRequestSchema = z.object({ sessionId: z.string().min(1).max(64) });
export const VoiceUsageRequestSchema = z.object({
  sessionId: z.string().min(1).max(64),
  seconds: z.number().int().min(1).max(3600),
});

export const UpdatePreferencesRequestSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  experienceLevel: z.enum(["NEW", "IN_TRAINING", "QUALIFIED_CPD"]).optional(),
  transcriptRetentionDays: z
    .union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)])
    .optional(),
  preferredMode: InteractionModeSchema.optional(),
});

/* ----------------------------- Responses ---------------------------- */

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ScenarioSummaryDTOSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.string(),
  difficulty: DifficultySchema,
  estimatedDurationMinutes: z.number(),
  approaches: z.array(TherapeuticApproachSchema),
  accessTier: AccessTierSchema,
  locked: z.boolean(),
  version: z.number(),
  presentingIssue: z.object({ label: z.string(), tags: z.array(z.string()) }),
  clientProfile: z.object({
    name: z.string(),
    age: z.number(),
    ageBand: AgeBandSchema,
    pronouns: z.string(),
    occupation: z.string(),
    communicationStyle: CommunicationStyleSchema,
    avatar: z.object({ initials: z.string(), hue: z.number() }),
  }),
  learningObjectives: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      dimension: z.enum(ASSESSMENT_DIMENSION_KEYS),
    }),
  ),
});
export type ScenarioSummaryDTO = z.infer<typeof ScenarioSummaryDTOSchema>;

export const ScenarioDetailDTOSchema = ScenarioSummaryDTOSchema.extend({
  briefing: z.string(),
  presentingIssue: z.object({
    label: z.string(),
    tags: z.array(z.string()),
    description: z.string(),
  }),
  clientProfile: ScenarioSummaryDTOSchema.shape.clientProfile.extend({
    background: z.string(),
    personality: z.array(z.string()),
  }),
  focusDimensions: z.array(z.enum(ASSESSMENT_DIMENSION_KEYS)),
  contentNotes: z.array(z.string()),
  /** Whether live voice is switched on for this scenario (the plan must also include voice). */
  voiceEnabled: z.boolean(),
});
export type ScenarioDetailDTO = z.infer<typeof ScenarioDetailDTOSchema>;

export const SessionStatusSchema = z.enum(["ACTIVE", "COMPLETED", "ABANDONED"]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const MessageDTOSchema = z.object({
  id: z.string(),
  speaker: z.enum(["STUDENT", "CLIENT", "SYSTEM"]),
  content: z.string(),
  sequenceNumber: z.number(),
  createdAt: z.string(),
});
export type MessageDTO = z.infer<typeof MessageDTOSchema>;

/** SKIPPED: feedback was turned off for the scenario when the session ended. */
export const AssessmentStatusSchema = z.enum([
  "PENDING",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "SKIPPED",
]);
export type AssessmentStatus = z.infer<typeof AssessmentStatusSchema>;

export const SessionSummaryDTOSchema = z.object({
  id: z.string(),
  scenario: z.object({
    id: z.string(),
    title: z.string(),
    slug: z.string(),
    difficulty: DifficultySchema,
  }),
  scenarioVersion: z.number(),
  status: SessionStatusSchema,
  interactionMode: InteractionModeSchema,
  startedAt: z.string(),
  completedAt: z.string().nullable(),
  lastActivityAt: z.string(),
  durationSeconds: z.number().nullable(),
  messageCount: z.number(),
  assessmentStatus: AssessmentStatusSchema.nullable(),
  /** STUDENT_ENDED or CLIENT_LEFT (the fictional client walked out); null while active. */
  endReason: z.enum(["STUDENT_ENDED", "CLIENT_LEFT"]).nullable(),
});
export type SessionSummaryDTO = z.infer<typeof SessionSummaryDTOSchema>;

export const SimulatorInfoSchema = z.object({
  provider: z.string(),
  mock: z.boolean(),
  label: z.string(),
});
export type SimulatorInfo = z.infer<typeof SimulatorInfoSchema>;

/**
 * Coarse, word-only description of how the client seems, for the opt-in guided practice mode
 * (beginner scenarios). Never a number.
 */
export const ClientSignalSchema = z.object({
  stance: ClientStanceSchema,
  words: z.string(),
});
export type ClientSignal = z.infer<typeof ClientSignalSchema>;

export const TimelinePointDTOSchema = z.object({
  turn: z.number(),
  sequenceNumber: z.number().nullable(),
  trust: z.number(),
  frustration: z.number(),
  stance: ClientStanceSchema,
  repaired: z.boolean(),
});
export type TimelinePointDTO = z.infer<typeof TimelinePointDTOSchema>;

export const SessionDetailDTOSchema = SessionSummaryDTOSchema.extend({
  messages: z.array(MessageDTOSchema),
  client: z.object({
    name: z.string(),
    age: z.number(),
    pronouns: z.string(),
    avatar: z.object({ initials: z.string(), hue: z.number() }),
  }),
  simulator: SimulatorInfoSchema,
  limits: z.object({ maxStudentMessages: z.number(), studentMessagesUsed: z.number() }),
  /** Whether the opt-in guided practice indicator is offered (beginner scenarios only). */
  guidedAvailable: z.boolean(),
  /** Present only when guided practice is available. */
  clientSignal: ClientSignalSchema.nullable(),
  /** Background revealed only once the session has ended, for reflective debrief. */
  debrief: z
    .object({
      hiddenBackground: z.string(),
      disclosed: z.array(z.object({ topic: z.string(), summary: z.string() })),
      notDisclosed: z.array(z.object({ topic: z.string(), summary: z.string() })),
      /** Comfort/frustration after each student turn, for the report timeline. */
      timeline: z.array(TimelinePointDTOSchema),
    })
    .nullable(),
});
export type SessionDetailDTO = z.infer<typeof SessionDetailDTOSchema>;

export const SendMessageResponseSchema = z.object({
  studentMessage: MessageDTOSchema,
  clientMessage: MessageDTOSchema,
  limits: z.object({ maxStudentMessages: z.number(), studentMessagesUsed: z.number() }),
  /** True when this reply was the client walking out; the session is now completed. */
  sessionEnded: z.boolean(),
  endReason: z.enum(["STUDENT_ENDED", "CLIENT_LEFT"]).nullable(),
  /** Present only for scenarios where guided practice is available. */
  clientSignal: ClientSignalSchema.nullable(),
});
export type SendMessageResponse = z.infer<typeof SendMessageResponseSchema>;

export const AssessmentResponseSchema = z.object({
  sessionId: z.string(),
  status: AssessmentStatusSchema,
  detail: z.enum(["basic", "full"]),
  report: AssessmentReportSchema.nullable(),
  error: z.string().nullable(),
});
export type AssessmentResponse = z.infer<typeof AssessmentResponseSchema>;

export const UsageDTOSchema = z.object({
  plan: PlanIdSchema,
  planName: z.string(),
  periodStart: z.string(),
  limits: z.object({
    monthlySessions: z.number(),
    maxStudentMessagesPerSession: z.number(),
    monthlyVoiceMinutes: z.number(),
    reportDetail: z.enum(["basic", "full"]),
    scenarioAccess: z.enum(["free_tier", "all"]),
    progressTrends: z.boolean(),
  }),
  used: z.object({ sessions: z.number(), voiceSeconds: z.number() }),
  remaining: z.object({ sessions: z.number(), voiceSeconds: z.number() }),
  subscription: z
    .object({
      status: z.string(),
      currentPeriodEnd: z.string().nullable(),
      cancelAtPeriodEnd: z.boolean(),
    })
    .nullable(),
});
export type UsageDTO = z.infer<typeof UsageDTOSchema>;

export const ProgressDTOSchema = z.object({
  totals: z.object({
    sessionsStarted: z.number(),
    sessionsCompleted: z.number(),
    practiceMinutes: z.number(),
    scenariosTried: z.number(),
  }),
  weeklyActivity: z.array(
    z.object({ weekStart: z.string(), sessions: z.number(), minutes: z.number() }),
  ),
  trendsAvailable: z.boolean(),
  dimensions: z.array(
    z.object({
      key: z.enum(ASSESSMENT_DIMENSION_KEYS),
      label: z.string(),
      assessedSessions: z.number(),
      latest: z.enum(INDICATORS).nullable(),
      history: z.array(
        z.object({ sessionId: z.string(), date: z.string(), indicator: z.enum(INDICATORS) }),
      ),
    }),
  ),
  practiseNext: z.array(
    z.object({ key: z.enum(ASSESSMENT_DIMENSION_KEYS), label: z.string(), reason: z.string() }),
  ),
  disclaimer: z.string(),
});
export type ProgressDTO = z.infer<typeof ProgressDTOSchema>;

export const VoiceSessionResponseSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    provider: z.string(),
    model: z.string(),
    clientSecret: z.string(),
    expiresAt: z.string(),
    connectUrl: z.string(),
    remainingVoiceSeconds: z.number(),
    disclosure: z.string(),
  }),
  z.object({
    available: z.literal(false),
    reason: z.enum([
      "not_configured",
      "plan_limit",
      "session_not_active",
      "provider_error",
      "scenario_disabled",
    ]),
    message: z.string(),
  }),
]);
export type VoiceSessionResponse = z.infer<typeof VoiceSessionResponseSchema>;

export const MeDTOSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string(),
    displayName: z.string(),
    isGuest: z.boolean(),
  }),
  profile: z.object({
    experienceLevel: z.enum(["NEW", "IN_TRAINING", "QUALIFIED_CPD"]),
    transcriptRetentionDays: z.number(),
    preferredMode: InteractionModeSchema,
  }),
  retentionPolicy: z.object({ defaultDays: z.number(), maxDays: z.number() }),
});
export type MeDTO = z.infer<typeof MeDTOSchema>;

export const HealthDTOSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  version: z.string(),
  database: z.enum(["ok", "error"]),
  providers: z.object({
    text: z.object({ provider: z.string(), mock: z.boolean(), issue: z.string().optional() }),
    assessment: z.object({
      provider: z.string(),
      mock: z.boolean(),
      issue: z.string().optional(),
    }),
    voice: z.object({ provider: z.string(), configured: z.boolean() }),
    billing: z.object({ configured: z.boolean() }),
  }),
  /** Present when server environment variables fail validation (names only, never values). */
  configError: z.string().optional(),
});
export type HealthDTO = z.infer<typeof HealthDTOSchema>;
