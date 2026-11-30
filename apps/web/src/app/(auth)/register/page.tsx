import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";
import { GuestSignIn } from "@/components/auth/guest-sign-in";
import { guestAccessEnabled } from "@/server/auth";
import { getCurrentUser } from "@/server/auth-helpers";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser().catch(() => null);
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Create your account</h1>
      <p className="mb-8 mt-2 text-ink-500">Start with a free introductory scenario.</p>
      {user?.isGuest && (
        <Notice className="mb-6" title="You're using a guest account">
          Creating an account keeps the practice sessions and feedback from your guest session.
        </Notice>
      )}
      <RegisterForm />
      {guestAccessEnabled() && !user && (
        <div className="mt-8">
          <GuestSignIn />
        </div>
      )}
    </>
  );
}
