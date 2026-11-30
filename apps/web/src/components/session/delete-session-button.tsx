"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "../ui";

export function DeleteSessionButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  if (!confirming)
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        <Trash2 aria-hidden className="size-4" /> Delete session
      </Button>
    );
  return (
    <span
      className="inline-flex flex-wrap items-center gap-2 text-sm"
      role="group"
      aria-label="Confirm deletion"
    >
      Delete transcript and feedback permanently?
      <Button
        variant="danger"
        size="sm"
        loading={loading}
        onClick={async () => {
          setLoading(true);
          await api(`/api/sessions/${sessionId}`, { method: "DELETE" });
          router.push("/sessions");
          router.refresh();
        }}
      >
        Delete
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </span>
  );
}
