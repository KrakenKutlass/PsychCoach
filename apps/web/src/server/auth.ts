import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { anonymous, bearer } from "better-auth/plugins";
import { prisma } from "./db";
import { env } from "./env";
import { sendPasswordResetEmail } from "./email";
import { cancelSubscriptionsForUser } from "./billing/stripe";
import { logger } from "./logger";
import { COMPLIMENTARY_STATUS, parseEmailList } from "@psycoach/shared";

/**
 * The origin the browser actually used to reach this server, derived from the Host header.
 * Browsers always send the real target Host, so an Origin equal to it is a same-origin request;
 * cross-site requests still fail the check. This lets the app work when opened via 127.0.0.1,
 * a LAN IP or a different port, not only the exact APP_URL.
 */
export function selfOrigin(request?: Request): string | null {
  if (!request) return null;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return null;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    new URL(request.url).protocol.replace(":", "");
  return `${proto}://${host.split(",")[0]!.trim()}`;
}

export const SUSPENDED_MESSAGE =
  "This account has been suspended. Please contact the PsychCoach team if you think this is a mistake.";

async function isEmailSuspended(email: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { suspendedAt: true },
  });
  return !!user?.suspendedAt;
}

/** Read per request so the flag can be changed without rebuilding. On unless "false". */
export function guestAccessEnabled() {
  return process.env.GUEST_ACCESS_ENABLED?.trim().toLowerCase() !== "false";
}

function createAuth() {
  const e = env();
  const configuredOrigins = [
    e.APP_URL,
    ...(e.AUTH_TRUSTED_ORIGINS?.split(",").map((s) => s.trim()) ?? []),
  ];
  const trustedOrigins = (request?: Request) => [...configuredOrigins, selfOrigin(request)];
  const rateLimitEnabled = e.RATE_LIMIT_DISABLED !== "true";

  return betterAuth({
    appName: "PsychCoach",
    baseURL: e.APP_URL,
    secret: e.AUTH_SECRET,
    trustedOrigins,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    user: {
      fields: { name: "displayName" },
      additionalFields: {
        over18Confirmed: { type: "boolean", required: true, defaultValue: false, input: true },
        // Set only by the admin panel; exposed on the session so every request can refuse it.
        suspendedAt: { type: "date", required: false, input: false },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await cancelSubscriptionsForUser(user.id);
        },
      },
    },
    session: {
      modelName: "authSession",
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24,
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 30,
      sendResetPassword: async ({ user, url }) => {
        await sendPasswordResetEmail(user.email, url);
      },
    },
    rateLimit: {
      enabled: rateLimitEnabled,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 300, max: 5 },
        "/request-password-reset": { window: 300, max: 3 },
        "/reset-password": { window: 300, max: 5 },
        "/delete-user": { window: 300, max: 3 },
        // Each guest gets a Free allowance, so limit how fast guest accounts can be created.
        "/sign-in/anonymous": { window: 300, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: e.APP_URL.startsWith("https://"),
      // Always enforce the CSRF origin check (Better Auth skips it when NODE_ENV=test otherwise).
      disableOriginCheck: false,
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/anonymous") {
          if (!guestAccessEnabled()) {
            throw new APIError("NOT_FOUND", { message: "Guest access is turned off." });
          }
          const body = (ctx.body ?? {}) as { over18Confirmed?: unknown };
          if (body.over18Confirmed !== true) {
            throw new APIError("BAD_REQUEST", {
              message: "PsychCoach is for adults. Please confirm you are 18 or over.",
            });
          }
        }
        if (ctx.path === "/sign-in/email") {
          const email = (ctx.body as { email?: unknown } | undefined)?.email;
          if (typeof email === "string" && (await isEmailSuspended(email))) {
            throw new APIError("FORBIDDEN", { message: SUSPENDED_MESSAGE });
          }
        }
        if (ctx.path === "/sign-up/email") {
          const body = (ctx.body ?? {}) as { over18Confirmed?: unknown };
          if (body.over18Confirmed !== true) {
            throw new APIError("BAD_REQUEST", {
              message: "PsychCoach is for adults. Please confirm you are 18 or over.",
            });
          }
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            // Guests confirmed 18+ in the request (checked in the before-hook above).
            if (ctx?.path === "/sign-in/anonymous") {
              return { data: { ...user, over18Confirmed: true } };
            }
          },
          after: async (user) => {
            await prisma.userProfile.upsert({
              where: { userId: user.id },
              create: { userId: user.id },
              update: {},
            });
            // Accounts listed in COMPLIMENTARY_PREMIUM_EMAILS get Premium as soon as they register.
            const listed = parseEmailList(process.env.COMPLIMENTARY_PREMIUM_EMAILS);
            if (
              !(user as { isAnonymous?: boolean }).isAnonymous &&
              listed.includes(user.email.toLowerCase())
            ) {
              await prisma.subscription.upsert({
                where: { userId: user.id },
                create: { userId: user.id, plan: "premium", status: COMPLIMENTARY_STATUS },
                update: { plan: "premium", status: COMPLIMENTARY_STATUS, currentPeriodEnd: null },
              });
              logger.info("auth.complimentary_premium_granted", { userId: user.id });
            }
          },
        },
      },
    },
    plugins: [
      bearer(),
      anonymous({
        emailDomainName: "guest.psycoach.invalid",
        generateName: () => "Guest",
        // When a guest registers a real account, move their practice history across before the
        // guest user is deleted.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          const from = anonymousUser.user.id;
          const to = newUser.user.id;
          await prisma.$transaction([
            prisma.session.updateMany({ where: { userId: from }, data: { userId: to } }),
            prisma.usageRecord.updateMany({ where: { userId: from }, data: { userId: to } }),
          ]);
          logger.info("auth.guest_linked", { from, to });
        },
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { psycoachAuth?: Auth };

/** Lazily created so builds don't need runtime secrets. */
export function getAuth(): Auth {
  if (!globalForAuth.psycoachAuth) globalForAuth.psycoachAuth = createAuth();
  return globalForAuth.psycoachAuth;
}
