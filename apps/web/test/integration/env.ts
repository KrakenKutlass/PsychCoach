// Integration tests run against a dedicated database (never the dev database).
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://psycoach:psycoach@localhost:5432/psycoach_test";
process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-0123456789";
process.env.APP_URL = "http://localhost:3000";
process.env.RATE_LIMIT_DISABLED = "true";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
// Ensure tests never call paid AI providers.
delete process.env.AI_TEXT_PROVIDER;
delete process.env.AI_ASSESSMENT_PROVIDER;
delete process.env.AI_VOICE_PROVIDER;
(process.env as Record<string, string>).NODE_ENV = "test";
