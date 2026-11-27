"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

export function BillingButton({
  workspaceId,
  action,
  label,
  primary = false,
}: {
  workspaceId: string;
  action: "checkout" | "portal";
  label: string;
  primary?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/stripe/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) {
      window.location.href = data.url;
      return;
    }
    setBusy(false);
    setError(data.error ?? "Something went wrong.");
  }

  return (
    <div>
      <button onClick={go} disabled={busy} className={primary ? "btn-primary" : "btn-secondary"}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {label}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
