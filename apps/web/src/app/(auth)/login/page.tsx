import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { GuestSignIn } from "@/components/auth/guest-sign-in";
import { guestAccessEnabled } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-8 mt-2 text-ink-500">Sign in to continue practising.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
      {guestAccessEnabled() && (
        <div className="mt-8">
          <GuestSignIn />
        </div>
      )}
    </>
  );
}
