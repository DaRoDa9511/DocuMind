import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role, Workspace } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID.test(value);
}

/** For pages: returns the user or redirects to /login. */
export async function requireUser(): Promise<{ supabase: SupabaseClient; user: User }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/** For API routes: returns the user or null. */
export async function getSessionUser(): Promise<{ supabase: SupabaseClient; user: User | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Reads a workspace through RLS, so it only returns one the user belongs to. */
export async function getWorkspace(supabase: SupabaseClient, workspaceId: string): Promise<Workspace | null> {
  if (!isUuid(workspaceId)) return null;
  const { data } = await supabase.from("workspaces").select("*").eq("id", workspaceId).maybeSingle();
  return (data as Workspace | null) ?? null;
}

export async function getRole(supabase: SupabaseClient, workspaceId: string, userId: string): Promise<Role | null> {
  if (!isUuid(workspaceId)) return null;
  const { data } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.role as Role | undefined) ?? null;
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}
