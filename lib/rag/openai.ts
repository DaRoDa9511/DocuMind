import "server-only";
import OpenAI from "openai";

let client: OpenAI | null = null;

export function openai(): OpenAI {
  if (!client) {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

export const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
export const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536 dimensions, matches the DB column

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 96) {
    const res = await openai().embeddings.create({ model: EMBEDDING_MODEL, input: texts.slice(i, i + 96) });
    out.push(...res.data.map((d) => d.embedding));
  }
  return out;
}

/** pgvector accepts the "[0.1,0.2,...]" text form through PostgREST. */
export function toVector(embedding: number[]) {
  return JSON.stringify(embedding);
}
