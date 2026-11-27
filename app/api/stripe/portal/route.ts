import { z } from "zod";
import { getRole, getSessionUser, getWorkspace, json } from "@/lib/workspaces";
import { siteUrl } from "@/lib/plans";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

const Body = z.object({ workspaceId: z.string().uuid() });

/** Opens the Stripe customer portal (change card, cancel, invoices). */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);

  const { supabase, user } = await getSessionUser();
  if (!user) return json({ error: "Please sign in again." }, 401);
  const ws = await getWorkspace(supabase, parsed.data.workspaceId);
  if (!ws) return json({ error: "Workspace not found." }, 404);
  if ((await getRole(supabase, ws.id, user.id)) !== "owner") return json({ error: "Only the owner can manage billing." }, 403);
  if (!ws.stripe_customer_id) return json({ error: "No billing account yet." }, 400);

  try {
    const session = await stripe().billingPortal.sessions.create({
      customer: ws.stripe_customer_id,
      return_url: `${siteUrl()}/app/${ws.id}/billing`,
    });
    return json({ url: session.url });
  } catch (err) {
    console.error("[stripe/portal]", err);
    return json({ error: "Could not open the billing portal." }, 500);
  }
}
