import type { Plan } from "./types";

export const PLANS: Record<
  Plan,
  { label: string; price: string; documents: number; messagesPerMonth: number; widget: boolean }
> = {
  free: { label: "Free", price: "$0", documents: 5, messagesPerMonth: 100, widget: true },
  pro: { label: "Pro", price: "$29/mo", documents: 200, messagesPerMonth: 5000, widget: true },
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
