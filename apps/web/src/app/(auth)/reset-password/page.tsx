import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/password-reset";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mb-8 mt-2 text-ink-500">
        Signing in elsewhere will be ended for your security.
      </p>
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </>
  );
}
