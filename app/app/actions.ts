"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/workspaces";

export async function createWorkspace(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 80) redirect(`/app?error=${encodeURIComponent("Give the workspace a name (max 80 characters).")}`);

  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("create_workspace", { p_name: name });
  if (error || !data) {
    if (error) console.error("[createWorkspace]", error);
    redirect(`/app?error=${encodeURIComponent("Could not create the workspace. Please try again.")}`);
  }
  redirect(`/app/${data as string}/documents`);
}
