"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpenText, ChevronLeft, Code2, CreditCard, FileText, LogOut, MessageSquare } from "lucide-react";
import type { Plan, Role } from "@/lib/types";
import { signOut } from "@/app/login/actions";

const items = [
  { href: "chat", label: "Chat", icon: MessageSquare },
  { href: "documents", label: "Documents", icon: FileText },
  { href: "analytics", label: "Analytics", icon: BarChart3 },
  { href: "widget", label: "Website widget", icon: Code2 },
  { href: "billing", label: "Plan & billing", icon: CreditCard },
];

export function Sidebar(props: { workspaceId: string; workspaceName: string; plan: Plan; role: Role; email: string }) {
  const pathname = usePathname();
  const base = `/app/${props.workspaceId}`;

  return (
    <aside className="flex shrink-0 flex-col border-b border-slate-200 bg-white md:h-full md:w-64 md:border-b-0 md:border-r">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>

      {/* Mobile: brand, workspace and sign-out share one row. Desktop: stacked. */}
      <div className="flex items-center gap-2 px-3 py-2 md:block md:px-0 md:py-0">
        <div className="flex items-center gap-2 font-semibold md:px-5 md:py-4">
          <BookOpenText className="h-5 w-5 text-brand-600" aria-hidden="true" />
          <span className="hidden sm:inline md:inline">DocuMind</span>
        </div>
        <Link
          href="/app"
          className="flex min-w-0 flex-1 items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-slate-50 md:mx-3 md:mb-3"
          aria-label={`${props.workspaceName}: back to all workspaces`}
        >
          <ChevronLeft className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span className="truncate font-medium">{props.workspaceName}</span>
          <span className="ml-auto rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
            {props.plan}
          </span>
        </Link>
        <form action={signOut} className="md:hidden">
          <button
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>

      <nav aria-label="Workspace" className="flex gap-1 overflow-x-auto px-3 pb-2 md:flex-col md:pb-0">
        {items.map((item) => {
          const href = `${base}/${item.href}`;
          const active = pathname.startsWith(href);
          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" /> {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-slate-200 p-4 md:block">
        <p className="truncate text-xs text-slate-600">{props.email}</p>
        <p className="text-xs capitalize text-slate-500">{props.role}</p>
        <form action={signOut} className="mt-2">
          <button className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
