import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const WIDGET_LIMIT = { limit: 20, windowSeconds: 60 };
export const APP_CHAT_LIMIT = { limit: 30, windowSeconds: 60 };

/** Best-effort client IP behind Vercel / proxies. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Records one hit and returns true if the request may proceed.
 * Fails open (allows) if the database call errors, so a rate-limit outage never blocks chat.
 */
export async function hitRateLimit(
  admin: SupabaseClient,
  key: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number },
): Promise<boolean> {
  const { data, error } = await admin.rpc("hit_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("[rate-limit]", error.message);
    return true;
  }
  return data === true;
}

export function tooManyRequests(windowSeconds: number) {
  return Response.json(
    { error: "You're sending messages too quickly. Please wait a minute and try again." },
    { status: 429, headers: { "Retry-After": String(windowSeconds) } },
  );
}
