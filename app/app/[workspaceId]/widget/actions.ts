"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getRole, getWorkspace, requireUser } from "@/lib/workspaces";

/** "https://www.Example.com/path" → "www.example.com" */
function toHost(line: string): string | null {
  const value = line.trim().toLowerCase();
  if (!value) return null;
  try {
    return new URL(value.includes("://") ? value : `https://${value}`).hostname || null;
  } catch {
    return null;
  }
}

export async function updateWidgetSettings(workspaceId: string, formData: FormData) {
  const { supabase, user } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) redirect("/app");
  const back = `/app/${ws.id}/widget`;
  if ((await getRole(supabase, ws.id, user.id)) !== "owner") {
    redirect(`${back}?error=${encodeURIComponent("Only the workspace owner can change these settings.")}`);
  }

  const domains = String(formData.get("allowed_domains") ?? "")
    .split(/[\n,]/)
    .map(toHost)
    .filter((h): h is string => !!h);

  // RLS + column grants: owners can only touch these columns.
  const { error } = await supabase
    .from("workspaces")
    .update({
      assistant_name: String(formData.get("assistant_name") ?? "Assistant").trim().slice(0, 40) || "Assistant",
      welcome_message: String(formData.get("welcome_message") ?? "").trim().slice(0, 300) || ws.welcome_message,
      widget_enabled: formData.get("widget_enabled") === "on",
      allowed_domains: [...new Set(domains)].slice(0, 20),
    })
    .eq("id", ws.id);

  if (error) {
    console.error("[updateWidgetSettings]", error);
    redirect(`${back}?error=${encodeURIComponent("Could not save the settings. Please try again.")}`);
  }
  revalidatePath(back);
  redirect(`${back}?saved=1`);
}
