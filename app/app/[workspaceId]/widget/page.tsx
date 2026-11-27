import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { getRole, getWorkspace, requireUser } from "@/lib/workspaces";
import { siteUrl } from "@/lib/plans";
import { CopySnippet } from "@/components/copy-snippet";
import { updateWidgetSettings } from "./actions";

export default async function WidgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { workspaceId } = await params;
  const { saved, error } = await searchParams;
  const { supabase, user } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();
  const isOwner = (await getRole(supabase, ws.id, user.id)) === "owner";

  const snippet = `<script src="${siteUrl()}/widget.js" data-key="${ws.widget_key}" data-color="#4f46e5" async></script>`;
  const save = updateWidgetSettings.bind(null, ws.id);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Website widget</h1>
        <p className="text-sm text-slate-500">Add the assistant to any website with one line of code.</p>
      </div>

      <section className="card space-y-3 p-5">
        <h2 className="font-medium">1. Paste this before &lt;/body&gt; on your site</h2>
        <CopySnippet code={snippet} />
        <a href={`/embed/${ws.widget_key}`} target="_blank" className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
          Preview the widget <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </section>

      <form action={save} className="card space-y-4 p-5">
        <h2 className="font-medium">2. Settings</h2>
        {saved && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Settings saved.</p>}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <fieldset disabled={!isOwner} className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="widget_enabled" defaultChecked={ws.widget_enabled} className="h-4 w-4 accent-brand-600" />
            Widget enabled
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Assistant name</span>
            <input name="assistant_name" defaultValue={ws.assistant_name} maxLength={40} className="input" />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Welcome message</span>
            <textarea name="welcome_message" defaultValue={ws.welcome_message} maxLength={300} rows={2} className="input" />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Allowed domains</span>
            <textarea
              name="allowed_domains"
              defaultValue={ws.allowed_domains.join("\n")}
              rows={3}
              placeholder={"example.com\nhelp.example.com"}
              className="input font-mono"
            />
            <span className="text-xs text-slate-500">
              One per line. Subdomains are included. Leave empty to allow any site (fine for testing, not for production).
            </span>
          </label>
          {isOwner ? (
            <button className="btn-primary">Save settings</button>
          ) : (
            <p className="text-xs text-slate-500">Only the workspace owner can change these settings.</p>
          )}
        </fieldset>
      </form>
    </div>
  );
}
