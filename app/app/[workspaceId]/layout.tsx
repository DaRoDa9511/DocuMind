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
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar workspaceId={ws.id} workspaceName={ws.name} plan={ws.plan} role={role ?? "member"} email={user.email ?? ""} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
