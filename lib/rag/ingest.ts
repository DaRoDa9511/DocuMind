import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentKind } from "@/lib/types";
import { extractText } from "./extract";
import { chunkPages } from "./chunk";
import { embedTexts, toVector } from "./openai";

/**
 * Extract → chunk → embed → store. Marks the document "ready" or "failed".
 * Runs inline in the upload request (fine for files up to ~10 MB on a 60s limit).
 */
export async function ingestDocument(
  admin: SupabaseClient,
  args: { workspaceId: string; documentId: string; buffer: Buffer; kind: DocumentKind },
) {
  const { workspaceId, documentId, buffer, kind } = args;
  try {
    const pages = await extractText(buffer, kind);
    const chunks = chunkPages(pages);
    if (chunks.length === 0) {
      throw new Error("No readable text found. Scanned PDFs (images) are not supported yet.");
    }

    const embeddings = await embedTexts(chunks.map((c) => c.content));
    const rows = chunks.map((c, i) => ({
      workspace_id: workspaceId,
      document_id: documentId,
      chunk_index: c.index,
      page: c.page,
      content: c.content,
      embedding: toVector(embeddings[i]),
    }));

    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await admin.from("chunks").insert(rows.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }

    await admin
      .from("documents")
      .update({
        status: "ready",
        chunk_count: rows.length,
        page_count: kind === "pdf" ? pages.length : null,
        error: null,
      })
      .eq("id", documentId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Processing failed";
    await admin.from("chunks").delete().eq("document_id", documentId);
    await admin.from("documents").update({ status: "failed", error: message.slice(0, 500) }).eq("id", documentId);
  }
}
