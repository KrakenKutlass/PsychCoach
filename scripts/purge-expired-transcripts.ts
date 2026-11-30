/**
 * Deletes practice sessions (transcripts + reports) older than the applicable retention period.
 * Schedule daily, e.g. `docker compose run --rm migrate pnpm retention:purge` from cron.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEFAULT_DAYS = Number(process.env.TRANSCRIPT_RETENTION_DAYS ?? 180);
const MAX_DAYS = Number(process.env.TRANSCRIPT_RETENTION_MAX_DAYS ?? 365);
const days = (d: number | null) => Math.min(d ?? DEFAULT_DAYS, MAX_DAYS);

async function main() {
  const now = Date.now();
  let deleted = 0;
  const custom = await prisma.userProfile.findMany({
    where: { transcriptRetentionDays: { not: null } },
    select: { userId: true, transcriptRetentionDays: true },
  });
  for (const p of custom) {
    const cutoff = new Date(now - days(p.transcriptRetentionDays) * 86400_000);
    deleted += (
      await prisma.session.deleteMany({ where: { userId: p.userId, startedAt: { lt: cutoff } } })
    ).count;
  }
  const cutoff = new Date(now - days(null) * 86400_000);
  deleted += (
    await prisma.session.deleteMany({
      where: {
        startedAt: { lt: cutoff },
        user: { OR: [{ profile: null }, { profile: { transcriptRetentionDays: null } }] },
      },
    })
  ).count;
  // Guest accounts with no sign-in activity for GUEST_RETENTION_DAYS are removed entirely
  // (cascades to their sessions, transcripts and reports).
  const guestDays = Number(process.env.GUEST_RETENTION_DAYS ?? 7);
  const guestCutoff = new Date(now - guestDays * 86400_000);
  const guests = (
    await prisma.user.deleteMany({
      where: {
        isAnonymous: true,
        createdAt: { lt: guestCutoff },
        authSessions: { none: { updatedAt: { gte: guestCutoff } } },
      },
    })
  ).count;
  console.log(
    JSON.stringify({ event: "retention.purged", deleted, guests, defaultDays: DEFAULT_DAYS }),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
