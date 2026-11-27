import Link from "next/link";
import { BookOpenText, FolderOpen, LogOut, Plus } from "lucide-react";
import { requireUser } from "@/lib/workspaces";
import { PLANS } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { signOut } from "@/app/login/actions";
import { createWorkspace } from "./actions";

type Row = { role: string; workspaces: { id: string; name: string; plan: Plan } | null };

export default async function WorkspacesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("workspace_members")
    .select("role, workspaces(id, name, plan)")
    .eq("user_id", user.id)
    .order("created_at");
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.workspaces);

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-10 flex items-center justify-between">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <BookOpenText className="h-6 w-6 text-brand-600" /> DocuMind
        </div>
        <form action={signOut}>
          <button className="btn-secondary"><LogOut className="h-4 w-4" /> Sign out</button>
        </form>
      </header>

      <h1 className="text-2xl font-semibold">Your workspaces</h1>
      <p className="mt-1 text-sm text-slate-500">Each workspace is a separate knowledge base with its own documents and widget.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {rows.map(({ role, workspaces: ws }) => (
          <Link key={ws!.id} href={`/app/${ws!.id}/chat`} className="card flex items-center gap-3 p-4 hover:border-brand-500">
            <FolderOpen className="h-5 w-5 text-brand-600" />
            <div className="min-w-0">
              <p className="truncate font-medium">{ws!.name}</p>
              <p className="text-xs capitalize text-slate-500">{role} · {PLANS[ws!.plan].label} plan</p>
            </div>
          </Link>
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-slate-500 sm:col-span-2">You don&apos;t have a workspace yet. Create your first one below.</p>
        )}
      </div>

      <form action={createWorkspace} className="card mt-8 space-y-3 p-5">
        <h2 className="font-medium">New workspace</h2>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <input name="name" className="input" placeholder="e.g. BrightVolt Support" aria-label="Workspace name" required maxLength={80} />
          <button className="btn-primary shrink-0"><Plus className="h-4 w-4" /> Create</button>
        </div>
      </form>
    </main>
  );
}
