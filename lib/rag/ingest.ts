import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentKind } from "@/lib/types";
import { extractText } from "./extract";
import { chunkPages } from "./chunk";
import { describeAIError, embedTexts, toVector } from "./openai";

/** An error whose message is safe to show to the user as-is. */
class IngestError extends Error {}

/** Turns any failure into a message for the documents table, without leaking internals. */
function userFacingError(err: unknown): string {
  if (err instanceof IngestError) return err.message;
  const ai = describeAIError(err);
  if (ai) return `Could not index the file: ${ai.appMessage}`;
  return "Could not index this file. Please try again.";
}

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
    const pages = await extractText(buffer, kind).catch(() => {
      throw new IngestError("Could not read this file. Make sure it isn't corrupted or password-protected.");
    });
    const chunks = chunkPages(pages);
    if (chunks.length === 0) {
      throw new IngestError("No readable text found. Scanned PDFs (images) are not supported yet.");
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
    if (!(err instanceof IngestError)) console.error("[ingest]", documentId, err);
    await admin.from("chunks").delete().eq("document_id", documentId);
    await admin
      .from("documents")
      .update({ status: "failed", error: userFacingError(err).slice(0, 500) })
      .eq("id", documentId);
  }
}
