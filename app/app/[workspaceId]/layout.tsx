import { notFound } from "next/navigation";
import { getRole, getWorkspace, requireUser } from "@/lib/workspaces";
import { Sidebar } from "@/components/sidebar";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const { supabase, user } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();
  const role = await getRole(supabase, ws.id, user.id);

  return (
    // Fixed-height shell: the sidebar stays put and each page scrolls inside <main>.
    <div className="flex h-dvh flex-col md:flex-row">
      <Sidebar workspaceId={ws.id} workspaceName={ws.name} plan={ws.plan} role={role ?? "member"} email={user.email ?? ""} />
      <main id="main" className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
