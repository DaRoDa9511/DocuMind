import { notFound } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { getWorkspace, requireUser } from "@/lib/workspaces";
import { computeAnalytics, type AnalyticsMessage } from "@/lib/analytics";

const DAYS = 14;

function pct(value: number | null) {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

export default async function AnalyticsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { supabase } = await requireUser();
  const ws = await getWorkspace(supabase, workspaceId);
  if (!ws) notFound();

  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("messages")
    .select("conversation_id, role, content, answered, feedback, citations, created_at")
    .eq("workspace_id", ws.id)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(5000);
  const a = computeAnalytics((data ?? []) as AnalyticsMessage[], DAYS);
  const maxDaily = Math.max(1, ...a.daily.map((d) => d.count));

  const stats = [
    { label: "Questions", value: a.questions.toLocaleString("en-US"), hint: `last ${DAYS} days` },
    { label: "Conversations", value: a.conversations.toLocaleString("en-US"), hint: "app + widget" },
    { label: "Answer rate", value: pct(a.answerRate), hint: "found in your docs" },
    { label: "Satisfaction", value: pct(a.satisfaction), hint: `${a.ratings} ratings` },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <p className="text-sm text-slate-500">What people ask, and where your documentation has gaps.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-5">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-1 text-3xl font-semibold">{s.value}</p>
            <p className="mt-1 text-xs text-slate-400">{s.hint}</p>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h2 className="font-medium">Questions per day</h2>
        <div className="mt-6 flex h-40 items-end gap-1.5">
          {a.daily.map((d) => (
            <div key={d.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-slate-500 opacity-0 group-hover:opacity-100">{d.count}</span>
              <div
                className="w-full rounded-t bg-brand-500"
                style={{ height: `${(d.count / maxDaily) * 100}%`, minHeight: d.count ? 4 : 1 }}
                title={`${d.date}: ${d.count}`}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-slate-400">
          <span>{a.daily[0]?.date}</span>
          <span>{a.daily[a.daily.length - 1]?.date}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 font-medium">
            <CircleHelp className="h-4 w-4 text-amber-500" /> Unanswered questions
          </h2>
          <p className="text-xs text-slate-500">Add documents that cover these to raise your answer rate.</p>
          <ul className="mt-4 divide-y divide-slate-100">
            {a.unanswered.map((u, i) => (
              <li key={i} className="flex justify-between gap-4 py-2 text-sm">
                <span className="text-slate-700">{u.question}</span>
                <span className="shrink-0 text-xs text-slate-400">{new Date(u.at).toLocaleDateString("en-US")}</span>
              </li>
            ))}
            {a.unanswered.length === 0 && <li className="py-6 text-center text-sm text-slate-500">Nothing here yet.</li>}
          </ul>
        </div>
        <div className="card p-5">
          <h2 className="font-medium">Most cited documents</h2>
          <ul className="mt-4 space-y-3">
            {a.topDocuments.map((d) => (
              <li key={d.name} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span className="truncate">{d.name}</span>
                  <span className="text-slate-500">{d.count}</span>
                </div>
                <div className="mt-1 h-1.5 rounded bg-slate-100">
                  <div className="h-1.5 rounded bg-brand-500" style={{ width: `${(d.count / a.topDocuments[0].count) * 100}%` }} />
                </div>
              </li>
            ))}
            {a.topDocuments.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No answers yet.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
