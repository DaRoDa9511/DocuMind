import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser, getWorkspace, json } from "@/lib/workspaces";
import { checkMessageLimit } from "@/lib/usage";
import { resolveConversation } from "@/lib/rag/conversations";
import { streamAnswer } from "@/lib/rag/answer";
import { describeAIError } from "@/lib/rag/openai";
import { APP_CHAT_LIMIT, hitRateLimit, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  workspaceId: z.string().uuid(),
  conversationId: z.string().uuid().nullish(),
  message: z.string().trim().min(1).max(2000),
});

/** In-app chat for signed-in workspace members. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const { workspaceId, conversationId, message } = parsed.data;

  const { supabase, user } = await getSessionUser();
  if (!user) return json({ error: "Please sign in again." }, 401);

  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) return json({ error: "Workspace not found." }, 404);

  const admin = createAdminClient();
  if (!(await hitRateLimit(admin, `app:${user.id}`, APP_CHAT_LIMIT))) {
    return tooManyRequests(APP_CHAT_LIMIT.windowSeconds);
  }
  const limitError = await checkMessageLimit(admin, ws);
  if (limitError) return json({ error: limitError }, 402);

  try {
    const convId = await resolveConversation(admin, { workspaceId, conversationId, source: "app", userId: user.id });
    return await streamAnswer({ admin, workspaceId, conversationId: convId, question: message, assistantName: ws.assistant_name });
  } catch (err) {
    console.error("[api/chat]", err);
    const ai = describeAIError(err);
    if (ai) return json({ error: ai.appMessage }, ai.status);
    return json({ error: "Could not answer right now. Please try again." }, 500);
  }
}
