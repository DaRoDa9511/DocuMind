import { notFound } from "next/navigation";
import { getRole, getWorkspace, requireUser } from "@/lib/workspaces";
import { getUsage } from "@/lib/usage";
import { PLANS } from "@/lib/plans";
import { BillingButton } from "@/components/billing-buttons";

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const ratio = Math.min(1, used / limit);
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-slate-500">
          {used.toLocaleString("en-US")} / {limit.toLocaleString("en-US")}
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-slate-100">
        <div
          className={`h-2 rounded-full ${ratio > 0.9 ? "bg-red-500" : "bg-brand-500"}`}
          style={{ width: `${Math.max(ratio * 100, used ? 2 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export default async function BillingPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ success?: string }>;
}) {
  const { workspaceId } = await params;
  const { success } = await searchParams;
  const { supabase, user } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();

  const isOwner = (await getRole(supabase, ws.id, user.id)) === "owner";
  const usage = await getUsage(supabase, ws.id);
  const plan = PLANS[ws.plan];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Plan & billing</h1>
        <p className="text-sm text-slate-500">Usage resets on the 1st of each month.</p>
      </div>

      {success && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Payment received. Your plan updates as soon as Stripe confirms it (usually a few seconds).
        </p>
      )}

      <section className="card space-y-5 p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">Current plan</p>
            <p className="text-2xl font-semibold">{plan.label}</p>
          </div>
          <p className="text-lg font-medium text-slate-600">{plan.price}</p>
        </div>
        <Meter label="Questions this month" used={usage.messages} limit={plan.messagesPerMonth} />
        <Meter label="Documents" used={usage.documents} limit={plan.documents} />
      </section>

      <section className="card p-5">
        {!isOwner ? (
          <p className="text-sm text-slate-500">Only the workspace owner can change the plan.</p>
        ) : ws.plan === "free" ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Upgrade to Pro</p>
              <p className="text-sm text-slate-500">
                {PLANS.pro.documents} documents and {PLANS.pro.messagesPerMonth.toLocaleString("en-US")} questions a month.
              </p>
            </div>
            <BillingButton workspaceId={ws.id} action="checkout" label="Upgrade" primary />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Manage subscription</p>
              <p className="text-sm text-slate-500">Update your card, download invoices or cancel.</p>
            </div>
            <BillingButton workspaceId={ws.id} action="portal" label="Open billing portal" />
          </div>
        )}
      </section>
    </div>
  );
}
