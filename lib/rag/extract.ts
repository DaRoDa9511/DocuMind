import "server-only";
import type { DocumentKind } from "@/lib/types";

export interface PageText {
  page: number | null;
  text: string;
}

export function detectKind(filename: string): DocumentKind | null {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf" || ext === "docx" || ext === "txt" || ext === "md") return ext;
  if (ext === "markdown") return "md";
  return null;
}

/** Extracts plain text. PDFs keep page numbers so answers can cite "page 4". */
export async function extractText(buffer: Buffer, kind: DocumentKind): Promise<PageText[]> {
  switch (kind) {
    case "pdf": {
      const { getDocumentProxy, extractText: extractPdf } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractPdf(pdf, { mergePages: false });
      return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
    }
    case "docx": {
      // mammoth is CommonJS; depending on the bundler the API is on the module or on .default.
      const mod = await import("mammoth");
      const mammoth = ("default" in mod && mod.default ? mod.default : mod) as typeof import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer });
      return [{ page: null, text: value }];
    }
    case "txt":
    case "md":
      return [{ page: null, text: buffer.toString("utf8") }];
  }
}
