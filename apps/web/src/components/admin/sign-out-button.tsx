"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { api } from "@/lib/api-client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/admin/logout", { method: "POST", json: {} }).catch(() => undefined);
        router.replace("/admin/login");
        router.refresh();
      }}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-white/80 hover:bg-white/10 hover:text-white"
    >
      <LogOut aria-hidden className="size-4" />
      Sign out
    </button>
  );
}
