import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/plans";
import { ChatPanel } from "@/components/chat-panel";
import type { Workspace } from "@/lib/types";

export const dynamic = "force-dynamic";

function hostAllowed(host: string, allowed: string[]) {
  return allowed.some((d) => host === d || host.endsWith(`.${d}`));
}

function Unavailable({ text }: { text: string }) {
  return <div className="flex h-screen items-center justify-center p-6 text-center text-sm text-slate-500">{text}</div>;
}

/**
 * Chat UI loaded inside the widget iframe. The parent page's address arrives as the
 * Referer header; we check it against the workspace's allowed domains.
 */
export default async function EmbedPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const admin = createAdminClient();
  const { data } = await admin
    .from("workspaces")
    .select("id, name, widget_key, widget_enabled, allowed_domains, assistant_name, welcome_message")
    .eq("widget_key", key)
    .maybeSingle();
  const ws = data as Pick<
    Workspace,
    "id" | "name" | "widget_key" | "widget_enabled" | "allowed_domains" | "assistant_name" | "welcome_message"
  > | null;

  if (!ws || !ws.widget_enabled) return <Unavailable text="This assistant is not available." />;

  if (ws.allowed_domains.length > 0) {
    const referer = (await headers()).get("referer");
    let host = "";
    try {
      host = referer ? new URL(referer).hostname : "";
    } catch {
      host = "";
    }
    const ownHost = new URL(siteUrl()).hostname;
    // No Referer at all (e.g. referrerpolicy="no-referrer") is treated as not allowed.
    if (host !== ownHost && !hostAllowed(host, ws.allowed_domains)) {
      return <Unavailable text="This assistant is not enabled for this website." />;
    }
  }

  return (
    <div className="h-screen">
      <ChatPanel
        compact
        endpoint="/api/widget/chat"
        body={{ widgetKey: ws.widget_key }}
        widgetKey={ws.widget_key}
        title={ws.assistant_name}
        welcome={ws.welcome_message}
      />
    </div>
  );
}
