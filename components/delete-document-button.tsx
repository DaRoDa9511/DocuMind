"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";

export function DeleteDocumentButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    setBusy(false);
    setConfirming(false);
    if (res.ok) router.refresh();
  }

  if (confirming) {
    return (
      <span className="flex items-center justify-end gap-2 text-xs">
        <span className="text-slate-500">Delete?</span>
        <button onClick={remove} disabled={busy} className="font-medium text-red-600 hover:underline">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Yes"}
        </button>
        <button onClick={() => setConfirming(false)} className="text-slate-500 hover:underline">No</button>
      </span>
    );
  }
  return (
    <button
      onClick={() => setConfirming(true)}
      aria-label={`Delete ${name}`}
      className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
