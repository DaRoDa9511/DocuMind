import { notFound } from "next/navigation";
import { getWorkspace, requireUser } from "@/lib/workspaces";
import { PLANS } from "@/lib/plans";
import type { DocumentRow } from "@/lib/types";
import { UploadZone } from "@/components/upload-zone";
import { DeleteDocumentButton } from "@/components/delete-document-button";

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS_STYLES: Record<DocumentRow["status"], string> = {
  ready: "bg-emerald-50 text-emerald-700",
  processing: "bg-amber-50 text-amber-700",
  failed: "bg-red-50 text-red-700",
};

export default async function DocumentsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();

  const { data } = await supabase
    .from("documents")
    .select("*")
    .eq("workspace_id", ws.id)
    .order("created_at", { ascending: false });
  const docs = (data ?? []) as DocumentRow[];
  const limit = PLANS[ws.plan].documents;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Documents</h1>
          <p className="text-sm text-slate-500">The assistant only answers from what you upload here.</p>
        </div>
        <p className="text-sm text-slate-500">{docs.length} / {limit} documents</p>
      </div>

      <UploadZone workspaceId={ws.id} />

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Sections</th>
              <th className="px-4 py-3 font-medium">Size</th>
              <th className="px-4 py-3 font-medium">Added</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {docs.map((d) => (
              <tr key={d.id}>
                <td className="max-w-xs px-4 py-3">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="text-xs uppercase text-slate-500">
                    {d.kind}
                    {d.page_count ? ` · ${d.page_count} pages` : ""}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[d.status]}`} title={d.error ?? ""}>
                    {d.status}
                  </span>
                  {d.error && <p className="mt-1 max-w-xs truncate text-xs text-red-600">{d.error}</p>}
                </td>
                <td className="px-4 py-3 text-slate-600">{d.chunk_count}</td>
                <td className="px-4 py-3 text-slate-600">{formatSize(d.size_bytes)}</td>
                <td className="px-4 py-3 text-slate-600">{new Date(d.created_at).toLocaleDateString("en-US")}</td>
                <td className="px-4 py-3 text-right">
                  <DeleteDocumentButton id={d.id} name={d.name} />
                </td>
              </tr>
            ))}
            {docs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">No documents yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
