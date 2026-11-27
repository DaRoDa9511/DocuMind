import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/workspaces";
import { checkMessageLimit } from "@/lib/usage";
import { resolveConversation } from "@/lib/rag/conversations";
import { streamAnswer } from "@/lib/rag/answer";
import { describeAIError } from "@/lib/rag/openai";
import { WIDGET_LIMIT, clientIp, hitRateLimit, tooManyRequests } from "@/lib/rate-limit";
import type { Workspace } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  widgetKey: z.string().min(10).max(100),
  conversationId: z.string().uuid().nullish(),
  message: z.string().trim().min(1).max(1000),
});

/**
 * Public chat used by the embeddable widget. The widget runs inside an iframe served
 * from this app (/embed/[key]), so requests are same-origin and need no CORS.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const { widgetKey, conversationId, message } = parsed.data;

  const admin = createAdminClient();
  // Per visitor and per widget: 20 messages / minute.
  if (!(await hitRateLimit(admin, `widget:${widgetKey}:${clientIp(req)}`, WIDGET_LIMIT))) {
    return tooManyRequests(WIDGET_LIMIT.windowSeconds);
  }

  const { data } = await admin
    .from("workspaces")
    .select("*")
    .eq("widget_key", widgetKey)
    .eq("widget_enabled", true)
    .maybeSingle();
  const ws = data as Workspace | null;
  if (!ws) return json({ error: "This assistant is not available." }, 404);

  const limitError = await checkMessageLimit(admin, ws);
  if (limitError) return json({ error: "The assistant is temporarily unavailable. Please try again later." }, 402);

  try {
    const convId = await resolveConversation(admin, { workspaceId: ws.id, conversationId, source: "widget" });
    return await streamAnswer({ admin, workspaceId: ws.id, conversationId: convId, question: message, assistantName: ws.assistant_name });
  } catch (err) {
    console.error("[api/widget/chat]", err);
    const ai = describeAIError(err);
    if (ai) return json({ error: ai.publicMessage }, ai.status);
    return json({ error: "Could not answer right now. Please try again." }, 500);
  }
}
