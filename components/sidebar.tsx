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
    <aside className="flex shrink-0 flex-col border-b border-slate-200 bg-white md:h-screen md:w-64 md:border-b-0 md:border-r md:sticky md:top-0">
      <div className="flex items-center gap-2 px-5 py-4 font-semibold">
        <BookOpenText className="h-5 w-5 text-brand-600" /> DocuMind
      </div>
      <Link href="/app" className="mx-3 mb-3 flex items-center gap-1 rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
        <ChevronLeft className="h-4 w-4 text-slate-400" />
        <span className="truncate font-medium">{props.workspaceName}</span>
        <span className="ml-auto rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700">
          {props.plan}
        </span>
      </Link>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
        {items.map((item) => {
          const href = `${base}/${item.href}`;
          const active = pathname.startsWith(href);
          return (
            <Link
              key={item.href}
              href={href}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden border-t border-slate-200 p-4 md:block">
        <p className="truncate text-xs text-slate-500">{props.email}</p>
        <p className="text-xs capitalize text-slate-400">{props.role}</p>
        <form action={signOut} className="mt-2">
          <button className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
