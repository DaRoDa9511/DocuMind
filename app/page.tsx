import Link from "next/link";
import {
  BarChart3,
  BookOpenText,
  Check,
  Code2,
  FileUp,
  MessageSquareQuote,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PLANS } from "@/lib/plans";

const features = [
  {
    icon: FileUp,
    title: "Upload what you already have",
    text: "PDF manuals, Word policies, Markdown FAQs. DocuMind reads, splits and indexes them in seconds.",
  },
  {
    icon: MessageSquareQuote,
    title: "Answers with citations",
    text: "Every answer points to the exact document and page, so your team can trust it and verify it.",
  },
  {
    icon: Code2,
    title: "Embed on your website",
    text: "One script tag adds a support assistant to your site, restricted to the domains you allow.",
  },
  {
    icon: BarChart3,
    title: "Learn what customers ask",
    text: "See top questions, answer rate, satisfaction, and the questions your docs don't cover yet.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    text: "Each workspace is isolated with Postgres Row Level Security. Your files never train a model.",
  },
  {
    icon: Sparkles,
    title: "Honest when it doesn't know",
    text: "If the answer isn't in your documents, it says so instead of making things up.",
  },
];

const steps = [
  { n: "1", title: "Create a workspace", text: "Sign up and name your knowledge base." },
  { n: "2", title: "Upload documents", text: "Drag in manuals, policies and FAQs." },
  { n: "3", title: "Ask or embed", text: "Chat in the app or paste the widget on your site." },
];

export default function Landing() {
  return (
    <div className="bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <BookOpenText className="h-6 w-6 text-brand-600" /> DocuMind
        </Link>
        <nav className="flex items-center gap-3 text-sm">
          <a href="#features" className="hidden text-slate-600 hover:text-slate-900 sm:block">Features</a>
          <a href="#pricing" className="hidden text-slate-600 hover:text-slate-900 sm:block">Pricing</a>
          <Link href="/login" className="btn-primary">Get started</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-20 pt-12 text-center sm:pt-20">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
          <Sparkles className="h-3.5 w-3.5" /> AI support assistant for your docs
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
          Your documentation, answering questions <span className="text-brand-600">24/7</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
          Upload your manuals, policies and FAQs. DocuMind answers your team and your customers instantly, and shows the
          exact page every answer came from.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/login" className="btn-primary px-6 py-3 text-base">Start free</Link>
          <a href="#how" className="btn-secondary px-6 py-3 text-base">How it works</a>
        </div>

        <div className="card mx-auto mt-16 max-w-3xl p-6 text-left">
          <div className="flex justify-end">
            <p className="max-w-md rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-sm text-white">
              My inverter shows error E-03. What should I do?
            </p>
          </div>
          <div className="mt-4 max-w-xl rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm text-slate-800">
            E-03 means the grid voltage is out of range. Switch off the AC and DC isolators, wait 5 minutes and switch them
            back on <sup className="font-semibold text-brand-600">[1]</sup>. If it appears more than 3 times in one day,
            book a technician visit, which is free during the warranty period{" "}
            <sup className="font-semibold text-brand-600">[2]</sup>.
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-md bg-white px-2 py-1 text-slate-600 ring-1 ring-slate-200">[1] brightvolt-inverter-manual.md</span>
              <span className="rounded-md bg-white px-2 py-1 text-slate-600 ring-1 ring-slate-200">[2] brightvolt-warranty-policy.pdf · p. 2</span>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold">Everything a support knowledge base needs</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="card p-6">
                <f.icon className="h-6 w-6 text-brand-600" />
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="py-20">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-center text-3xl font-bold">Live in three steps</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 font-semibold text-white">
                  {s.n}
                </div>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-4xl px-6">
          <h2 className="text-center text-3xl font-bold">Simple pricing</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {(["free", "pro"] as const).map((key) => {
              const p = PLANS[key];
              return (
                <div key={key} className={`card p-8 ${key === "pro" ? "ring-2 ring-brand-600" : ""}`}>
                  <h3 className="text-lg font-semibold">{p.label}</h3>
                  <p className="mt-2 text-4xl font-bold">{p.price}</p>
                  <ul className="mt-6 space-y-2 text-sm text-slate-600">
                    <li className="flex gap-2"><Check className="h-4 w-4 text-brand-600" /> {p.documents} documents</li>
                    <li className="flex gap-2"><Check className="h-4 w-4 text-brand-600" /> {p.messagesPerMonth.toLocaleString("en-US")} questions / month</li>
                    <li className="flex gap-2"><Check className="h-4 w-4 text-brand-600" /> Website widget</li>
                    <li className="flex gap-2"><Check className="h-4 w-4 text-brand-600" /> Analytics</li>
                  </ul>
                  <Link href="/login" className={`${key === "pro" ? "btn-primary" : "btn-secondary"} mt-8 w-full`}>
                    {key === "pro" ? "Start with Pro" : "Start free"}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="py-10 text-center text-sm text-slate-500">
        DocuMind · Built with Next.js, Supabase (pgvector) and OpenAI
      </footer>
    </div>
  );
}
