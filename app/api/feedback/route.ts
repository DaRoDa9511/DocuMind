import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser, getWorkspace, json } from "@/lib/workspaces";

const Body = z.object({
  messageId: z.string().uuid(),
  value: z.union([z.literal(1), z.literal(-1)]),
  widgetKey: z.string().max(100).optional(),
});

/** 👍 / 👎 on an assistant answer, from the app or the widget. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const { messageId, value, widgetKey } = parsed.data;

  const admin = createAdminClient();
  const { data: msg } = await admin
    .from("messages")
    .select("id, workspace_id, role")
    .eq("id", messageId)
    .maybeSingle();
  if (!msg || msg.role !== "assistant") return json({ error: "Not found." }, 404);

  if (widgetKey) {
    const { data: ws } = await admin.from("workspaces").select("id").eq("widget_key", widgetKey).maybeSingle();
    if (!ws || ws.id !== msg.workspace_id) return json({ error: "Forbidden." }, 403);
  } else {
    const { supabase, user } = await getSessionUser();
    if (!user || !(await getWorkspace(supabase, msg.workspace_id as string))) {
      return json({ error: "Forbidden." }, 403);
    }
  }

  await admin.from("messages").update({ feedback: value }).eq("id", messageId);
  return json({ ok: true });
}
