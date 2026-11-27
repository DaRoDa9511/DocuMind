import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

/** Keeps workspaces.plan in sync with Stripe. The source of truth for billing is Stripe. */
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const admin = createAdminClient();
  const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      const workspaceId = session.metadata?.workspace_id ?? session.client_reference_id;
      if (workspaceId && session.mode === "subscription") {
        await admin
          .from("workspaces")
          .update({
            plan: "pro",
            stripe_customer_id: idOf(session.customer),
            stripe_subscription_id: idOf(session.subscription),
          })
          .eq("id", workspaceId);
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const active =
        event.type === "customer.subscription.updated" && ["active", "trialing", "past_due"].includes(sub.status);
      const update = admin
        .from("workspaces")
        .update({ plan: active ? "pro" : "free", stripe_subscription_id: active ? sub.id : null });
      const workspaceId = sub.metadata?.workspace_id;
      if (workspaceId) await update.eq("id", workspaceId);
      else await update.eq("stripe_customer_id", idOf(sub.customer) ?? "");
      break;
    }
  }

  return Response.json({ received: true });
}
