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

export interface AIErrorInfo {
  status: number;
  /** For workspace members (in-app): says what to fix. */
  appMessage: string;
  /** For the public widget: never reveals configuration details. */
  publicMessage: string;
}

const PUBLIC_UNAVAILABLE = "The assistant is temporarily unavailable. Please try again later.";

/** Maps OpenAI failures (bad key, no quota, overload) to safe, actionable messages. */
export function describeAIError(err: unknown): AIErrorInfo | null {
  if (err instanceof Error && err.message === "OPENAI_API_KEY is not set") {
    return { status: 503, appMessage: "The AI service is not configured (missing OpenAI API key).", publicMessage: PUBLIC_UNAVAILABLE };
  }
  if (!(err instanceof OpenAI.APIError)) return null;
  if (err.status === 401) {
    return { status: 503, appMessage: "The OpenAI API key is invalid. Update OPENAI_API_KEY on the server.", publicMessage: PUBLIC_UNAVAILABLE };
  }
  if (err.status === 429 && err.code === "insufficient_quota") {
    return { status: 503, appMessage: "The OpenAI account has run out of credit. Add billing to keep answering.", publicMessage: PUBLIC_UNAVAILABLE };
  }
  if (err.status === 429) {
    return { status: 503, appMessage: "The AI service is busy right now. Try again in a moment.", publicMessage: "The assistant is busy right now. Please try again in a moment." };
  }
  return { status: 502, appMessage: "The AI service returned an error. Try again in a moment.", publicMessage: PUBLIC_UNAVAILABLE };
}

/** pgvector accepts the "[0.1,0.2,...]" text form through PostgREST. */
export function toVector(embedding: number[]) {
  return JSON.stringify(embedding);
}
