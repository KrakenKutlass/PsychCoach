import type { Prisma } from "@prisma/client";
import type { MeDTO, UpdatePreferencesRequestSchema } from "@psycoach/shared";
import type { z } from "zod";
import { prisma } from "./db";
import { env } from "./env";
import { notFound } from "./http";
import { effectiveRetentionDays } from "./retention";

export async function getMe(userId: string): Promise<MeDTO> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
  if (!user) throw notFound("User");
  const profile = user.profile ?? (await prisma.userProfile.create({ data: { userId } }));
  const prefs = (profile.preferences ?? {}) as { preferredMode?: "TEXT" | "VOICE" };
  return {
    user: {
      id: user.id,
      email: user.isAnonymous ? "" : user.email,
      displayName: user.displayName,
      isGuest: user.isAnonymous,
    },
    profile: {
      experienceLevel: profile.experienceLevel,
      transcriptRetentionDays: effectiveRetentionDays(profile.transcriptRetentionDays),
      preferredMode: prefs.preferredMode === "VOICE" ? "VOICE" : "TEXT",
    },
    retentionPolicy: {
      defaultDays: env().TRANSCRIPT_RETENTION_DAYS,
      maxDays: env().TRANSCRIPT_RETENTION_MAX_DAYS,
    },
  };
}

export async function updateMe(
  userId: string,
  input: z.infer<typeof UpdatePreferencesRequestSchema>,
) {
  if (input.displayName)
    await prisma.user.update({ where: { id: userId }, data: { displayName: input.displayName } });
  const current = await prisma.userProfile.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
  const prefs = { ...((current.preferences ?? {}) as Record<string, unknown>) };
  if (input.preferredMode) prefs.preferredMode = input.preferredMode;
  await prisma.userProfile.update({
    where: { userId },
    data: {
      ...(input.experienceLevel ? { experienceLevel: input.experienceLevel } : {}),
      ...(input.transcriptRetentionDays
        ? { transcriptRetentionDays: input.transcriptRetentionDays }
        : {}),
      preferences: prefs as Prisma.InputJsonValue,
    },
  });
  return getMe(userId);
}

/** Data export (subject access): everything we hold about the user, as JSON. */
export async function exportUserData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      createdAt: true,
      profile: true,
      subscription: { select: { plan: true, status: true, currentPeriodEnd: true } },
      sessions: {
        include: {
          messages: { orderBy: { sequenceNumber: "asc" } },
          assessment: true,
          scenario: { select: { title: true } },
        },
      },
      usageRecords: { select: { usageType: true, quantity: true, createdAt: true } },
    },
  });
  if (!user) throw notFound("User");
  return { exportedAt: new Date().toISOString(), ...user };
}
