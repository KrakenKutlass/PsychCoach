import { hashPassword } from "better-auth/crypto";
import type { Prisma } from "@prisma/client";
import {
  parseEmailList,
  resolvePlan,
  startOfUtcMonth,
  type AdminUserFilter,
  type PlanId,
  type PlanSource,
} from "@psycoach/shared";
import { prisma } from "../db";
import { HttpError, notFound } from "../http";
import { logger } from "../logger";
import { activeOverridePlan, effectivePlanLimits, getMonthlyUsage } from "../entitlements";
import { env } from "../env";
import { cancelSubscriptionsForUser } from "../billing/stripe";

const PAGE_SIZE = 25;
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

const userInclude = {
  subscription: true,
  planOverride: true,
  _count: { select: { sessions: true } },
} satisfies Prisma.UserInclude;

type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export interface EffectivePlan {
  plan: PlanId;
  source: PlanSource;
}

/**
 * Explains a user's effective plan without changing anything. Mirrors the priority used by
 * getEntitlements: admin override, then the complimentary env list (unless they pay via Stripe),
 * then the subscription record.
 */
export function describePlan(user: UserRow, now = new Date()): EffectivePlan {
  const override = activeOverridePlan(user.planOverride, now);
  if (override) return { plan: override, source: "admin" };
  const sub = user.subscription;
  const paid = !!sub?.providerSubscriptionId && PAID_STATUSES.has(sub.status);
  const listed =
    !user.isAnonymous &&
    parseEmailList(process.env.COMPLIMENTARY_PREMIUM_EMAILS).includes(user.email.toLowerCase());
  if (listed && !paid) return { plan: "premium", source: "complimentary-env" };
  const plan = resolvePlan(sub, now);
  if (!sub) return { plan, source: "none" };
  return {
    plan,
    source: sub.providerSubscriptionId ? "stripe" : plan === "premium" ? "manual" : "none",
  };
}

function toListItem(u: UserRow, now: Date) {
  const effective = describePlan(u, now);
  return {
    id: u.id,
    email: u.isAnonymous ? null : u.email,
    displayName: u.displayName,
    isGuest: u.isAnonymous,
    createdAt: u.createdAt.toISOString(),
    suspended: !!u.suspendedAt,
    plan: effective.plan,
    planSource: effective.source,
    subscriptionStatus: u.subscription?.status ?? null,
    sessionCount: u._count.sessions,
  };
}

export type AdminUserListItem = ReturnType<typeof toListItem>;

export async function listUsers(opts: { q?: string; filter?: AdminUserFilter; page?: number }) {
  const now = new Date();
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const q = opts.q?.trim().slice(0, 200);
  const and: Prisma.UserWhereInput[] = [];
  if (q) {
    and.push({
      OR: [
        { email: { contains: q, mode: "insensitive" } },
        { displayName: { contains: q, mode: "insensitive" } },
        { id: q },
      ],
    });
  }
  const filter = opts.filter ?? "all";
  if (filter === "registered") and.push({ isAnonymous: false });
  if (filter === "guests") and.push({ isAnonymous: true });
  if (filter === "suspended") and.push({ suspendedAt: { not: null } });

  if (filter === "premium") {
    // Effective plan needs the env list and expiry rules, so narrow in SQL then confirm in code.
    const listed = parseEmailList(process.env.COMPLIMENTARY_PREMIUM_EMAILS);
    and.push({
      OR: [
        { planOverride: { plan: "premium" } },
        { subscription: { plan: "premium" } },
        ...(listed.length ? [{ email: { in: listed } }] : []),
      ],
    });
    const rows = await prisma.user.findMany({
      where: { AND: and },
      include: userInclude,
      orderBy: { createdAt: "desc" },
    });
    const premium = rows.filter((u) => describePlan(u, now).plan === "premium");
    return {
      users: premium.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((u) => toListItem(u, now)),
      total: premium.length,
      page,
      pageSize: PAGE_SIZE,
    };
  }

  const where: Prisma.UserWhereInput = { AND: and };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: userInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.user.count({ where }),
  ]);
  return { users: rows.map((u) => toListItem(u, now)), total, page, pageSize: PAGE_SIZE };
}

async function loadUser(userId: string): Promise<UserRow> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: userInclude });
  if (!user) throw notFound("User");
  return user;
}

export async function getUserDetail(userId: string) {
  const now = new Date();
  const user = await loadUser(userId);
  const [usage, lastSession, hasPassword, audit] = await Promise.all([
    getMonthlyUsage(userId, now),
    prisma.session.findFirst({
      where: { userId },
      orderBy: { lastActivityAt: "desc" },
      select: { lastActivityAt: true },
    }),
    prisma.account.count({ where: { userId, providerId: "credential" } }),
    prisma.adminAuditEntry.findMany({
      where: { targetUserId: userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const effective = describePlan(user, now);
  const limits = (await effectivePlanLimits())[effective.plan];
  const sub = user.subscription;
  return {
    ...toListItem(user, now),
    suspendedAt: user.suspendedAt?.toISOString() ?? null,
    suspendedReason: user.suspendedReason,
    hasPassword: hasPassword > 0,
    lastActiveAt: lastSession?.lastActivityAt.toISOString() ?? null,
    override: user.planOverride
      ? {
          plan: user.planOverride.plan,
          expiresAt: user.planOverride.expiresAt?.toISOString() ?? null,
          expired: activeOverridePlan(user.planOverride, now) === null,
          note: user.planOverride.note,
          updatedAt: user.planOverride.updatedAt.toISOString(),
        }
      : null,
    subscription: sub
      ? {
          plan: sub.plan,
          status: sub.status,
          stripeManaged: !!sub.providerSubscriptionId,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        }
      : null,
    usage: {
      periodStart: startOfUtcMonth(now).toISOString(),
      sessionsUsed: usage.sessionsThisMonth,
      sessionsLimit: limits.monthlySessions,
      voiceMinutesUsed: Math.round(usage.voiceSecondsThisMonth / 60),
      voiceMinutesLimit: limits.monthlyVoiceMinutes,
    },
    audit: audit.map(toAuditDTO),
  };
}

export type AdminUserDetail = Awaited<ReturnType<typeof getUserDetail>>;

function toAuditDTO(e: {
  id: string;
  action: string;
  targetUserId: string | null;
  details: Prisma.JsonValue;
  note: string | null;
  createdAt: Date;
}) {
  return {
    id: e.id,
    action: e.action,
    targetUserId: e.targetUserId,
    details: e.details,
    note: e.note,
    createdAt: e.createdAt.toISOString(),
  };
}

export async function audit(
  action: string,
  targetUserId: string | null,
  details: Prisma.InputJsonValue = {},
  note?: string | null,
  tx: Prisma.TransactionClient = prisma,
) {
  await tx.adminAuditEntry.create({
    data: { action, targetUserId, details, note: note?.trim() || null },
  });
  logger.info(`admin.${action}`, { targetUserId });
}

const planSnapshot = (u: UserRow) => {
  const e = describePlan(u);
  return { plan: e.plan, source: e.source };
};

export async function setPlanOverride(
  userId: string,
  input: { plan: PlanId; expiresAt: string | null; note?: string },
) {
  const user = await loadUser(userId);
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "invalid_expiry", "The expiry date must be in the future.");
  }
  const note = input.note?.trim() || null;
  await prisma.$transaction(async (tx) => {
    await tx.planOverride.upsert({
      where: { userId },
      create: { userId, plan: input.plan, expiresAt, note },
      update: { plan: input.plan, expiresAt, note },
    });
    await audit(
      "plan.override_set",
      userId,
      {
        before: planSnapshot(user),
        after: { plan: input.plan, source: "admin", expiresAt: expiresAt?.toISOString() ?? null },
      },
      note,
      tx,
    );
  });
}

export async function clearPlanOverride(userId: string, note?: string) {
  const user = await loadUser(userId);
  if (!user.planOverride)
    throw new HttpError(409, "no_override", "This user has no plan override.");
  await prisma.$transaction(async (tx) => {
    await tx.planOverride.delete({ where: { userId } });
    await audit(
      "plan.override_cleared",
      userId,
      {
        before: planSnapshot(user),
        after: planSnapshot({ ...user, planOverride: null }),
      },
      note,
      tx,
    );
  });
}

export async function cancelStripeSubscription(userId: string, note?: string) {
  const user = await loadUser(userId);
  const sub = user.subscription;
  if (!sub?.providerSubscriptionId || !PAID_STATUSES.has(sub.status)) {
    throw new HttpError(
      409,
      "no_stripe_subscription",
      "This user has no active Stripe subscription.",
    );
  }
  if (!env().STRIPE_SECRET_KEY) {
    throw new HttpError(
      503,
      "stripe_not_configured",
      "Stripe is not configured on this server, so the subscription cannot be cancelled here.",
    );
  }
  // Throws a 502 HttpError if Stripe is unreachable or not configured correctly.
  await cancelSubscriptionsForUser(userId);
  // Stripe's webhook brings the record up to date; mark it now so the panel reflects the change.
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({ where: { userId }, data: { status: "canceled" } });
    await audit(
      "subscription.cancelled",
      userId,
      { before: { status: sub.status }, after: { status: "canceled" } },
      note,
      tx,
    );
  });
}

export async function suspendUser(userId: string, reason: string) {
  const user = await loadUser(userId);
  if (user.suspendedAt)
    throw new HttpError(409, "already_suspended", "This user is already suspended.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { suspendedAt: new Date(), suspendedReason: reason.trim() },
    });
    // Sign them out everywhere (web cookies and Android bearer tokens).
    await tx.authSession.deleteMany({ where: { userId } });
    await audit(
      "user.suspended",
      userId,
      { before: { suspended: false }, after: { suspended: true } },
      reason,
      tx,
    );
  });
}

export async function reactivateUser(userId: string, note?: string) {
  const user = await loadUser(userId);
  if (!user.suspendedAt) throw new HttpError(409, "not_suspended", "This user is not suspended.");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { suspendedAt: null, suspendedReason: null },
    });
    await audit(
      "user.reactivated",
      userId,
      { before: { suspended: true }, after: { suspended: false } },
      note,
      tx,
    );
  });
}

export async function setTemporaryPassword(userId: string, password: string, note?: string) {
  const user = await loadUser(userId);
  if (user.isAnonymous) {
    throw new HttpError(409, "guest_account", "Guest accounts have no password to set.");
  }
  const hash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.account.updateMany({
      where: { userId, providerId: "credential" },
      data: { password: hash },
    });
    if (updated.count === 0) {
      throw new HttpError(
        409,
        "no_password_account",
        "This user does not sign in with a password.",
      );
    }
    await tx.authSession.deleteMany({ where: { userId } });
    // Never record the password itself.
    await audit("user.password_set", userId, {}, note, tx);
  });
}

export async function deleteUser(userId: string, confirmEmail: string, note?: string) {
  const user = await loadUser(userId);
  const expected = user.isAnonymous ? user.id : user.email;
  if (confirmEmail.trim().toLowerCase() !== expected.toLowerCase()) {
    throw new HttpError(
      400,
      "confirmation_mismatch",
      user.isAnonymous
        ? "Type the guest's user id to confirm."
        : "Type the user's email address exactly to confirm.",
    );
  }
  // Stop billing first so a deleted user is never charged again.
  await cancelSubscriptionsForUser(userId);
  await prisma.$transaction(async (tx) => {
    // Cascades remove sessions, transcripts, assessments, usage and subscription records.
    await tx.user.delete({ where: { id: userId } });
    // Keep no email or name for a deleted person; ids and plan values only.
    await audit(
      "user.deleted",
      userId,
      {
        before: { ...planSnapshot(user), guest: user.isAnonymous, sessions: user._count.sessions },
      },
      note,
      tx,
    );
  });
}

export async function listAudit(page = 1) {
  const p = Math.max(1, Math.floor(page));
  const [rows, total] = await Promise.all([
    prisma.adminAuditEntry.findMany({
      orderBy: { createdAt: "desc" },
      skip: (p - 1) * 50,
      take: 50,
    }),
    prisma.adminAuditEntry.count(),
  ]);
  const ids = [...new Set(rows.map((r) => r.targetUserId).filter((x): x is string => !!x))];
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, email: true, isAnonymous: true },
  });
  const label = new Map(users.map((u) => [u.id, u.isAnonymous ? "Guest" : u.email]));
  return {
    entries: rows.map((r) => ({
      ...toAuditDTO(r),
      targetLabel: r.targetUserId ? (label.get(r.targetUserId) ?? null) : null,
    })),
    total,
    page: p,
    pageSize: 50,
  };
}

export async function adminStats(now = new Date()) {
  const monthStart = startOfUtcMonth(now);
  const listed = parseEmailList(process.env.COMPLIMENTARY_PREMIUM_EMAILS);
  const [registered, guests, suspended, activeSessions, sessionsThisMonth, premiumCandidates] =
    await Promise.all([
      prisma.user.count({ where: { isAnonymous: false } }),
      prisma.user.count({ where: { isAnonymous: true } }),
      prisma.user.count({ where: { suspendedAt: { not: null } } }),
      prisma.session.count({
        where: { status: "ACTIVE", lastActivityAt: { gte: new Date(now.getTime() - 30 * 60_000) } },
      }),
      prisma.session.count({ where: { startedAt: { gte: monthStart } } }),
      prisma.user.findMany({
        where: {
          OR: [
            { planOverride: { plan: "premium" } },
            { subscription: { plan: "premium" } },
            ...(listed.length ? [{ email: { in: listed } }] : []),
          ],
        },
        include: userInclude,
      }),
    ]);
  const premium = premiumCandidates.filter((u) => describePlan(u, now).plan === "premium").length;
  return { registered, guests, premium, suspended, activeSessions, sessionsThisMonth };
}
