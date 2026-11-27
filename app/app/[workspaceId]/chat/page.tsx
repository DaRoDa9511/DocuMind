import Link from "next/link";
import { notFound } from "next/navigation";
import { FileUp } from "lucide-react";
import { getWorkspace, requireUser } from "@/lib/workspaces";
import { ChatPanel } from "@/components/chat-panel";

export default async function ChatPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();

  const { data: docs } = await supabase
    .from("documents")
    .select("name")
    .eq("workspace_id", ws.id)
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(3);

  if (!docs?.length) {
    return (
      <div className="flex h-full min-h-[70vh] items-center justify-center p-6">
        <div className="card max-w-md p-8 text-center">
          <FileUp className="mx-auto h-10 w-10 text-brand-600" />
          <h1 className="mt-4 text-lg font-semibold">Add your first document</h1>
          <p className="mt-2 text-sm text-slate-500">
            Upload a manual, policy or FAQ and the assistant will answer from it, with citations.
          </p>
          <Link href={`/app/${ws.id}/documents`} className="btn-primary mt-6">Upload documents</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-7rem)] md:h-screen">
      <ChatPanel
        endpoint="/api/chat"
        body={{ workspaceId: ws.id }}
        title={`Ask ${ws.name}`}
        welcome={ws.welcome_message}
        suggestions={["What topics do these documents cover?", "Summarize the key policies", "How do I contact support?"]}
      />
    </div>
  );
}
