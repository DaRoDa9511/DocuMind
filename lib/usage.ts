import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANS } from "@/lib/plans";
import type { Workspace } from "@/lib/types";

function monthStart() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

export async function getUsage(client: SupabaseClient, workspaceId: string) {
  const [messages, documents] = await Promise.all([
    client
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("role", "user")
      .gte("created_at", monthStart()),
    client.from("documents").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId),
  ]);
  return { messages: messages.count ?? 0, documents: documents.count ?? 0 };
}

/** Returns an error message when the workspace is over its monthly message limit. */
export async function checkMessageLimit(admin: SupabaseClient, ws: Workspace): Promise<string | null> {
  const { messages } = await getUsage(admin, ws.id);
  const limit = PLANS[ws.plan].messagesPerMonth;
  return messages >= limit
    ? `This workspace reached its limit of ${limit} questions this month. Upgrade to keep chatting.`
    : null;
}

export async function checkDocumentLimit(admin: SupabaseClient, ws: Workspace): Promise<string | null> {
  const { documents } = await getUsage(admin, ws.id);
  const limit = PLANS[ws.plan].documents;
  return documents >= limit
    ? `The ${PLANS[ws.plan].label} plan allows ${limit} documents. Delete one or upgrade.`
    : null;
}
