"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { FileText, Loader2, RotateCcw, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Citation } from "@/lib/types";

const SEPARATOR = "\u001E";

type ChatMessage = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  answered?: boolean;
  feedback?: 1 | -1;
  pending?: boolean;
};

/** Renders [1] markers as small citation badges. */
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <>
      {parts.map((part, i) =>
        /^\[\d+\]$/.test(part) ? (
          <sup key={i} className="mx-0.5 rounded bg-brand-100 px-1 text-[10px] font-semibold text-brand-700">
            {part.slice(1, -1)}
          </sup>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function ChatPanel({
  endpoint,
  body,
  widgetKey,
  title,
  welcome,
  suggestions = [],
  compact = false,
}: {
  endpoint: string;
  body: Record<string, string>;
  widgetKey?: string;
  title?: string;
  welcome: string;
  suggestions?: string[];
  compact?: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function patchLast(patch: Partial<ChatMessage>) {
    setMessages((prev) => {
      const next = [...prev];
      next[next.length - 1] = { ...next[next.length - 1], ...patch };
      return next;
    });
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    setError(null);
    setInput("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", content: question }, { role: "assistant", content: "", pending: true }]);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, conversationId, message: question }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong. Please try again.");
      }
      const cid = res.headers.get("x-conversation-id");
      if (cid) setConversationId(cid);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let raw = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        patchLast({ content: raw.split(SEPARATOR)[0] });
      }
      raw += decoder.decode();

      const [answer, meta] = raw.split(SEPARATOR);
      const parsed = meta ? (JSON.parse(meta) as { messageId: string; answered: boolean; citations: Citation[] }) : null;
      patchLast({
        content: answer.trim(),
        id: parsed?.messageId,
        citations: parsed?.citations ?? [],
        answered: parsed?.answered,
        pending: false,
      });
    } catch (err) {
      setMessages((prev) => prev.slice(0, -1));
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function rate(id: string, value: 1 | -1) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, feedback: value } : m)));
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId: id, value, widgetKey }),
    }).catch(() => undefined);
  }

  function reset() {
    setMessages([]);
    setConversationId(null);
    setError(null);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {title && (
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <p className="font-semibold">{title}</p>
          {messages.length > 0 && (
            <button onClick={reset} className="flex items-center gap-1 rounded text-xs text-slate-600 hover:text-slate-900">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> New chat
            </button>
          )}
        </div>
      )}

      <div
        role="log"
        aria-live="polite"
        aria-busy={loading}
        aria-label="Conversation"
        className={`min-h-0 flex-1 space-y-4 overflow-y-auto ${compact ? "p-3" : "p-6"}`}
      >
        <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm">{welcome}</div>

        {messages.length === 0 && suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:border-brand-500 hover:text-brand-700"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-sm text-white">
                {m.content}
              </p>
            </div>
          ) : (
            <div key={i} className="max-w-[90%]">
              <div className="whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-800">
                {m.pending && !m.content ? (
                  <span className="flex items-center gap-2 text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Searching your documents…
                  </span>
                ) : (
                  <AnswerText text={m.content} />
                )}
              </div>

              {!!m.citations?.length && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.citations.map((c) => (
                    <span
                      key={c.n}
                      title={c.snippet}
                      className="flex max-w-full items-center gap-1 rounded-md bg-white px-2 py-1 text-xs text-slate-600 ring-1 ring-slate-200"
                    >
                      <FileText className="h-3 w-3 shrink-0 text-brand-600" />
                      <span className="font-semibold">[{c.n}]</span>
                      <span className="truncate">{c.documentName}</span>
                      {c.page && <span className="shrink-0 text-slate-500">· p. {c.page}</span>}
                    </span>
                  ))}
                </div>
              )}

              {m.id && !m.pending && (
                <div className="mt-1 flex gap-1 text-slate-500">
                  <button
                    aria-label="Helpful"
                    aria-pressed={m.feedback === 1}
                    onClick={() => rate(m.id!, 1)}
                    className={`rounded p-1 hover:bg-slate-100 ${m.feedback === 1 ? "text-emerald-600" : ""}`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    aria-label="Not helpful"
                    aria-pressed={m.feedback === -1}
                    onClick={() => rate(m.id!, -1)}
                    className={`rounded p-1 hover:bg-slate-100 ${m.feedback === -1 ? "text-red-600" : ""}`}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ),
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className={`flex gap-2 border-t border-slate-200 ${compact ? "p-2" : "p-4"}`}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question…"
          aria-label="Your question"
          maxLength={compact ? 1000 : 2000}
          className="input"
          disabled={loading}
        />
        <button className="btn-primary shrink-0" disabled={loading || !input.trim()} aria-label="Send">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}
