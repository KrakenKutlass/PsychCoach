import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Create your account</h1>
      <p className="mb-8 mt-2 text-ink-500">Start with a free introductory scenario.</p>
      <RegisterForm />
    </>
  );
}
