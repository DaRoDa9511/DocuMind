import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser, isUuid, json } from "@/lib/workspaces";

export const runtime = "nodejs";

/** Delete a document, its file and its chunks. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "Not found." }, 404);

  const { supabase, user } = await getSessionUser();
  if (!user) return json({ error: "Please sign in again." }, 401);

  // Read through RLS: only returns the document if the user is a member of its workspace.
  const { data: doc } = await supabase.from("documents").select("id, storage_path").eq("id", id).maybeSingle();
  if (!doc) return json({ error: "Not found." }, 404);

  const admin = createAdminClient();
  const { error: storageError } = await admin.storage.from("documents").remove([doc.storage_path as string]);
  if (storageError) console.error("[api/documents/delete] storage", storageError);
  const { error } = await admin.from("documents").delete().eq("id", id); // chunks cascade
  if (error) {
    console.error("[api/documents/delete]", error);
    return json({ error: "Could not delete the document. Please try again." }, 500);
  }
  return json({ ok: true });
}
