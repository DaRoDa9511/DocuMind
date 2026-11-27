import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid } from "@/lib/workspaces";

/** Reuses a conversation if it belongs to this workspace and channel, otherwise starts a new one. */
export async function resolveConversation(
  admin: SupabaseClient,
  args: { workspaceId: string; conversationId?: string | null; source: "app" | "widget"; userId?: string | null },
): Promise<string> {
  const { workspaceId, conversationId, source, userId = null } = args;

  if (conversationId && isUuid(conversationId)) {
    let query = admin
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("workspace_id", workspaceId)
      .eq("source", source);
    if (source === "app" && userId) query = query.eq("user_id", userId);
    const { data } = await query.maybeSingle();
    if (data) return data.id as string;
  }

  const { data, error } = await admin
    .from("conversations")
    .insert({ workspace_id: workspaceId, source, user_id: userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}
