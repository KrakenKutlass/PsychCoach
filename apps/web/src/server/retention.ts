import { prisma } from "./db";
import { env } from "./env";
import { logger } from "./logger";

/**
 * Transcript retention: sessions (with messages and assessments) are deleted once older than the
 * user's chosen retention period, or the server default (TRANSCRIPT_RETENTION_DAYS). Users can
 * also delete any session, or all sessions, at any time. Usage records are kept (without content)
 * so monthly allowances remain accurate.
 */
export function effectiveRetentionDays(userDays: number | null | undefined) {
  const e = env();
  const days = userDays ?? e.TRANSCRIPT_RETENTION_DAYS;
  return Math.min(days, e.TRANSCRIPT_RETENTION_MAX_DAYS);
}

export async function purgeExpiredTranscripts(now = new Date()) {
  const e = env();
  const profiles = await prisma.userProfile.findMany({
    where: { transcriptRetentionDays: { not: null } },
    select: { userId: true, transcriptRetentionDays: true },
  });
  let deleted = 0;
  for (const p of profiles) {
    const cutoff = new Date(
      now.getTime() - effectiveRetentionDays(p.transcriptRetentionDays) * 86400_000,
    );
    const r = await prisma.session.deleteMany({
      where: { userId: p.userId, startedAt: { lt: cutoff } },
    });
    deleted += r.count;
  }
  const defaultCutoff = new Date(now.getTime() - effectiveRetentionDays(null) * 86400_000);
  const r = await prisma.session.deleteMany({
    where: {
      startedAt: { lt: defaultCutoff },
      user: { OR: [{ profile: null }, { profile: { transcriptRetentionDays: null } }] },
    },
  });
  deleted += r.count;
  const guestCutoff = new Date(now.getTime() - e.GUEST_RETENTION_DAYS * 86400_000);
  const guests = await prisma.user.deleteMany({
    where: {
      isAnonymous: true,
      createdAt: { lt: guestCutoff },
      authSessions: { none: { updatedAt: { gte: guestCutoff } } },
    },
  });
  logger.info("retention.purged", {
    deleted,
    guests: guests.count,
    defaultDays: e.TRANSCRIPT_RETENTION_DAYS,
  });
  return deleted;
}
