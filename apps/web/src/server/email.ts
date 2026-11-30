import { logger } from "./logger";
import { env } from "./env";

/**
 * Email delivery boundary. No email provider is wired in the MVP.
 * In development the password-reset link is printed to the server console so the flow can be
 * exercised locally; in production, configure SMTP_URL and implement the transport here.
 */
export async function sendPasswordResetEmail(to: string, url: string) {
  const e = env();
  if (e.SMTP_URL) {
    // Integration boundary: plug a maintained mail library (e.g. nodemailer) in here.
    logger.warn("email.smtp_not_implemented", { kind: "password_reset" });
    return;
  }
  if (e.NODE_ENV !== "production") {
    console.log(`\n[dev-mailbox] Password reset for ${to}:\n  ${url}\n`);
    return;
  }
  logger.warn("email.not_configured", { kind: "password_reset" });
}
