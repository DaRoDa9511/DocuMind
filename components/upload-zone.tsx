"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, UploadCloud, XCircle } from "lucide-react";

type Item = { name: string; state: "uploading" | "done" | "error"; message?: string };

export function UploadZone({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const busy = items.some((i) => i.state === "uploading");

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    setItems((prev) => [...list.map((f) => ({ name: f.name, state: "uploading" as const })), ...prev].slice(0, 12));

    // One at a time keeps each request well inside the server time limit.
    for (const file of list) {
      const form = new FormData();
      form.append("file", file);
      form.append("workspaceId", workspaceId);
      let next: Item;
      try {
        const res = await fetch("/api/documents", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) next = { name: file.name, state: "error", message: data.error ?? "Upload failed" };
        else if (data.status === "failed") next = { name: file.name, state: "error", message: data.error ?? "Could not read the file" };
        else next = { name: file.name, state: "done", message: `${data.chunk_count} sections indexed` };
      } catch {
        next = { name: file.name, state: "error", message: "Network error" };
      }
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.name === file.name && i.state === "uploading");
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = next;
        return copy;
      });
      router.refresh();
    }
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files);
        }}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !busy) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Upload documents: PDF, DOCX, TXT or Markdown, up to 10 MB each"
        aria-disabled={busy}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
          dragging ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-white hover:border-brand-500"
        }`}
      >
        <UploadCloud className="h-8 w-8 text-brand-600" />
        <p className="mt-3 text-sm font-medium">Drop files here or click to browse</p>
        <p className="mt-1 text-xs text-slate-500">PDF, DOCX, TXT or Markdown · up to 10 MB each</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md,.markdown"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className="mt-4 space-y-2" aria-live="polite">
          {items.map((item, i) => (
            <li key={`${item.name}-${i}`} className="flex items-center gap-2 text-sm">
              {item.state === "uploading" && <Loader2 className="h-4 w-4 animate-spin text-brand-600" />}
              {item.state === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              {item.state === "error" && <XCircle className="h-4 w-4 text-red-600" />}
              <span className="truncate font-medium">{item.name}</span>
              <span className="truncate text-slate-500">
                {item.state === "uploading" ? "Reading and indexing…" : item.message}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
