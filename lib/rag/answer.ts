import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Citation, Match } from "@/lib/types";
import { CHAT_MODEL, embedTexts, openai, toVector } from "./openai";

/**
 * Stream protocol: the answer text is streamed as plain text, then a record
 * separator (\u001E) followed by JSON metadata: { messageId, answered, citations }.
 */
export const STREAM_SEPARATOR = "\u001E";
const NO_ANSWER = "[[NO_ANSWER]]";
const MIN_SIMILARITY = Number(process.env.RAG_MIN_SIMILARITY ?? "0.3");
const FALLBACK =
  "I couldn't find that in the documentation. Try rephrasing your question, or contact the team directly.";

export async function retrieve(admin: SupabaseClient, workspaceId: string, query: string): Promise<Match[]> {
  const [embedding] = await embedTexts([query]);
  const { data, error } = await admin.rpc("match_chunks", {
    p_workspace_id: workspaceId,
    p_embedding: toVector(embedding),
    p_match_count: 6,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as Match[];
}

function systemPrompt(assistantName: string) {
  return `You are ${assistantName}, a support assistant that answers ONLY from the numbered sources you are given.
Rules:
- Reply in the same language as the user's question.
- Use only facts found in the sources. Cite every claim with its source number in square brackets, like [1] or [2][3].
- Be concise and practical: short paragraphs or bullet points, no filler.
- If the sources do not contain the answer, start your reply with ${NO_ANSWER} and then write one short sentence saying you couldn't find it in the documentation. Never guess or use outside knowledge.`;
}

function streamHeaders(conversationId: string) {
  return {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Conversation-Id": conversationId,
  };
}

export async function streamAnswer(args: {
  admin: SupabaseClient;
  workspaceId: string;
  conversationId: string;
  question: string;
  assistantName: string;
}): Promise<Response> {
  const { admin, workspaceId, conversationId, question, assistantName } = args;
  const encoder = new TextEncoder();

  // Recent turns for follow-up questions (read before inserting the new one).
  const { data: history } = await admin
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(6);

  await admin
    .from("messages")
    .insert({ conversation_id: conversationId, workspace_id: workspaceId, role: "user", content: question });

  // Follow-ups like "and the price?" retrieve better with the previous question attached.
  const lastUserTurn = (history ?? []).find((h) => h.role === "user")?.content as string | undefined;
  const searchQuery = lastUserTurn && question.length < 60 ? `${lastUserTurn}\n${question}` : question;

  const matches = await retrieve(admin, workspaceId, searchQuery);
  const topSimilarity = matches[0]?.similarity ?? 0;
  const relevant = matches.filter((m) => m.similarity >= MIN_SIMILARITY);
  const sources: Citation[] = relevant.map((m, i) => ({
    n: i + 1,
    documentId: m.document_id,
    documentName: m.document_name,
    page: m.page,
    snippet: m.content.slice(0, 240),
  }));

  const { data: placeholder, error } = await admin
    .from("messages")
    .insert({
      conversation_id: conversationId,
      workspace_id: workspaceId,
      role: "assistant",
      content: "",
      top_similarity: topSimilarity,
      answered: relevant.length > 0,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const messageId = placeholder.id as string;

  const finish = async (content: string, answered: boolean, citations: Citation[]) => {
    await admin.from("messages").update({ content, answered, citations }).eq("id", messageId);
    return STREAM_SEPARATOR + JSON.stringify({ messageId, answered, citations });
  };

  // Nothing relevant: answer honestly without calling the model.
  if (relevant.length === 0) {
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(FALLBACK));
        controller.enqueue(encoder.encode(await finish(FALLBACK, false, [])));
        controller.close();
      },
    });
    return new Response(stream, { headers: streamHeaders(conversationId) });
  }

  const context = relevant
    .map((m, i) => `[${i + 1}] ${m.document_name}${m.page ? ` (page ${m.page})` : ""}\n${m.content}`)
    .join("\n\n---\n\n");

  const prior = (history ?? [])
    .slice()
    .reverse()
    .filter((h) => h.content)
    .map((h) => ({ role: h.role as "user" | "assistant", content: h.content as string }));

  const completion = await openai().chat.completions.create({
    model: CHAT_MODEL,
    stream: true,
    temperature: 0.2,
    messages: [
      { role: "system", content: systemPrompt(assistantName) },
      ...prior,
      { role: "user", content: `Sources:\n\n${context}\n\nQuestion: ${question}` },
    ],
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (text: string) => {
        if (text) controller.enqueue(encoder.encode(text));
      };
      let full = "";
      let pending = "";
      let decided = false;
      let noAnswer = false;

      // Hold back the first characters until we know whether the reply starts with the NO_ANSWER marker.
      const decide = () => {
        decided = true;
        const trimmed = pending.trimStart();
        if (trimmed.startsWith(NO_ANSWER)) {
          noAnswer = true;
          emit(trimmed.slice(NO_ANSWER.length).trimStart());
        } else {
          emit(pending);
        }
      };

      try {
        for await (const part of completion) {
          const delta = part.choices[0]?.delta?.content ?? "";
          if (!delta) continue;
          full += delta;
          if (decided) {
            emit(delta);
            continue;
          }
          pending += delta;
          const trimmed = pending.trimStart();
          if (trimmed.length >= NO_ANSWER.length || !NO_ANSWER.startsWith(trimmed)) decide();
        }
        if (!decided) decide();

        const content = (noAnswer ? full.replace(NO_ANSWER, "") : full).trim() || FALLBACK;
        const used = new Set([...content.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
        const citations = noAnswer ? [] : sources.filter((s) => used.size === 0 || used.has(s.n));
        emit(await finish(content, !noAnswer, citations));
      } catch (err) {
        console.error("[streamAnswer]", err);
        const note = "\n\nSorry, something went wrong while generating the answer.";
        emit(note);
        emit(await finish((full + note).trim(), false, []));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: streamHeaders(conversationId) });
}
