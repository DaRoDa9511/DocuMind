import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser, getWorkspace, isUuid, json } from "@/lib/workspaces";
import { checkDocumentLimit } from "@/lib/usage";
import { MAX_FILE_BYTES } from "@/lib/plans";
import { detectKind } from "@/lib/rag/extract";
import { ingestDocument } from "@/lib/rag/ingest";

export const runtime = "nodejs";
export const maxDuration = 60;

const CONTENT_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
} as const;

/** Upload one file, store it, and index it for search. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const workspaceId = String(form?.get("workspaceId") ?? "");
  if (!(file instanceof File) || !isUuid(workspaceId)) return json({ error: "Missing file or workspace." }, 400);

  const kind = detectKind(file.name);
  if (!kind) return json({ error: "Supported formats: PDF, DOCX, TXT and Markdown." }, 415);
  if (file.size === 0) return json({ error: "The file is empty." }, 400);
  if (file.size > MAX_FILE_BYTES) return json({ error: "Files must be 10 MB or smaller." }, 413);

  const { supabase, user } = await getSessionUser();
  if (!user) return json({ error: "Please sign in again." }, 401);
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) return json({ error: "Workspace not found." }, 404);

  const admin = createAdminClient();
  const limitError = await checkDocumentLimit(admin, ws);
  if (limitError) return json({ error: limitError }, 402);

  const documentId = crypto.randomUUID();
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
  const storagePath = `${ws.id}/${documentId}/${safeName}`;

  const { error: insertError } = await admin.from("documents").insert({
    id: documentId,
    workspace_id: ws.id,
    name: file.name.slice(0, 200),
    kind,
    size_bytes: file.size,
    storage_path: storagePath,
    status: "processing",
    created_by: user.id,
  });
  if (insertError) {
    console.error("[api/documents] insert", insertError);
    return json({ error: "Could not save the document. Please try again." }, 500);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage
    .from("documents")
    .upload(storagePath, buffer, { contentType: CONTENT_TYPES[kind], upsert: false });
  if (uploadError) {
    console.error("[api/documents] upload", uploadError);
    await admin.from("documents").delete().eq("id", documentId);
    return json({ error: "Upload failed. Please try again." }, 500);
  }

  await ingestDocument(admin, { workspaceId: ws.id, documentId, buffer, kind });

  const { data: doc } = await admin.from("documents").select("*").eq("id", documentId).single();
  return json(doc);
}
