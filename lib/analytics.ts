import type { Citation } from "./types";

export interface AnalyticsMessage {
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  answered: boolean | null;
  feedback: -1 | 1 | null;
  citations: Citation[] | null;
  created_at: string;
}

export interface Analytics {
  questions: number;
  conversations: number;
  answerRate: number | null;
  satisfaction: number | null;
  ratings: number;
  daily: { date: string; count: number }[];
  unanswered: { question: string; at: string }[];
  topDocuments: { name: string; count: number }[];
}

/** Aggregates the last N days of messages. Expects rows sorted by created_at ascending. */
export function computeAnalytics(rows: AnalyticsMessage[], days = 14): Analytics {
  const user = rows.filter((r) => r.role === "user");
  const assistant = rows.filter((r) => r.role === "assistant" && r.content);

  const answeredCount = assistant.filter((r) => r.answered).length;
  const up = assistant.filter((r) => r.feedback === 1).length;
  const down = assistant.filter((r) => r.feedback === -1).length;

  // Daily question volume, oldest → newest, including empty days.
  const byDay = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    byDay.set(d.toISOString().slice(0, 10), 0);
  }
  for (const r of user) {
    const key = r.created_at.slice(0, 10);
    if (byDay.has(key)) byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }

  // Pair each unanswered reply with the question just before it in the same conversation.
  const lastQuestion = new Map<string, AnalyticsMessage>();
  const unanswered: Analytics["unanswered"] = [];
  for (const r of rows) {
    if (r.role === "user") lastQuestion.set(r.conversation_id, r);
    else if (r.answered === false && r.content) {
      const q = lastQuestion.get(r.conversation_id);
      if (q) unanswered.push({ question: q.content, at: q.created_at });
    }
  }

  const docCounts = new Map<string, number>();
  for (const r of assistant) {
    const names = new Set((r.citations ?? []).map((c) => c.documentName));
    names.forEach((n) => docCounts.set(n, (docCounts.get(n) ?? 0) + 1));
  }

  return {
    questions: user.length,
    conversations: new Set(user.map((r) => r.conversation_id)).size,
    answerRate: assistant.length ? answeredCount / assistant.length : null,
    satisfaction: up + down ? up / (up + down) : null,
    ratings: up + down,
    daily: [...byDay.entries()].map(([date, count]) => ({ date, count })),
    unanswered: unanswered.reverse().slice(0, 15),
    topDocuments: [...docCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  };
}
