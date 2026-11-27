import type { PageText } from "./extract";

export interface Chunk {
  index: number;
  page: number | null;
  content: string;
}

const MAX_CHARS = 1200;
const OVERLAP = 200;

function clean(text: string) {
  return text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits text into ~1200-character chunks with 200 characters of overlap,
 * preferring to cut at paragraph or sentence boundaries. Chunks never span pages.
 */
export function chunkPages(pages: PageText[]): Chunk[] {
  const out: Chunk[] = [];
  for (const { page, text } of pages) {
    const body = clean(text);
    if (!body) continue;

    let start = 0;
    while (start < body.length) {
      let end = Math.min(start + MAX_CHARS, body.length);
      if (end < body.length) {
        const window = body.slice(start, end);
        const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf(". "), window.lastIndexOf("\n"));
        if (cut > MAX_CHARS * 0.5) end = start + cut + 1;
      }
      const content = body.slice(start, end).trim();
      if (content.length >= 20) out.push({ index: out.length, page, content });
      if (end >= body.length) break;
      start = Math.max(end - OVERLAP, start + 1);
    }
  }
  return out;
}
