import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { bearer } from "better-auth/plugins";
import { prisma } from "./db";
import { env } from "./env";
import { sendPasswordResetEmail } from "./email";
import { cancelSubscriptionsForUser } from "./billing/stripe";

function createAuth() {
  const e = env();
  const trustedOrigins = [
    e.APP_URL,
    ...(e.AUTH_TRUSTED_ORIGINS?.split(",").map((s) => s.trim()) ?? []),
  ];
  const rateLimitEnabled = e.RATE_LIMIT_DISABLED !== "true";

  return betterAuth({
    appName: "PsyCoach",
    baseURL: e.APP_URL,
    secret: e.AUTH_SECRET,
    trustedOrigins,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    user: {
      fields: { name: "displayName" },
      additionalFields: {
        over18Confirmed: { type: "boolean", required: true, defaultValue: false, input: true },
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
      },
    },
    advanced: {
      useSecureCookies: e.APP_URL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const body = (ctx.body ?? {}) as { over18Confirmed?: unknown };
          if (body.over18Confirmed !== true) {
            throw new APIError("BAD_REQUEST", {
              message: "PsyCoach is for adults. Please confirm you are 18 or over.",
            });
          }
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await prisma.userProfile.upsert({
              where: { userId: user.id },
              create: { userId: user.id },
              update: {},
            });
          },
        },
      },
    },
    plugins: [bearer()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { psycoachAuth?: Auth };

/** Lazily created so builds don't need runtime secrets. */
export function getAuth(): Auth {
  if (!globalForAuth.psycoachAuth) globalForAuth.psycoachAuth = createAuth();
  return globalForAuth.psycoachAuth;
}
