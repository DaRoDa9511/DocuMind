import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRole, getSessionUser, getWorkspace, json } from "@/lib/workspaces";
import { siteUrl } from "@/lib/plans";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

const Body = z.object({ workspaceId: z.string().uuid() });

/** Starts a Stripe Checkout session for the Pro plan. Owners only. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);

  const { supabase, user } = await getSessionUser();
  if (!user) return json({ error: "Please sign in again." }, 401);
  const ws = await getWorkspace(supabase, parsed.data.workspaceId);
  if (!ws) return json({ error: "Workspace not found." }, 404);
  if ((await getRole(supabase, ws.id, user.id)) !== "owner") return json({ error: "Only the owner can manage billing." }, 403);
  if (!process.env.STRIPE_PRO_PRICE_ID) return json({ error: "Billing is not configured yet." }, 500);

  try {
    let customerId = ws.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe().customers.create({
        email: user.email ?? undefined,
        name: ws.name,
        metadata: { workspace_id: ws.id },
      });
      customerId = customer.id;
      await createAdminClient().from("workspaces").update({ stripe_customer_id: customerId }).eq("id", ws.id);
    }

    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: process.env.STRIPE_PRO_PRICE_ID, quantity: 1 }],
      client_reference_id: ws.id,
      metadata: { workspace_id: ws.id },
      subscription_data: { metadata: { workspace_id: ws.id } },
      success_url: `${siteUrl()}/app/${ws.id}/billing?success=1`,
      cancel_url: `${siteUrl()}/app/${ws.id}/billing`,
    });
    return json({ url: session.url });
  } catch (err) {
    console.error("[stripe/checkout]", err);
    return json({ error: "Could not start checkout." }, 500);
  }
}
