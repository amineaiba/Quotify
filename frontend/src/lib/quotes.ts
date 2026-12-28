import { api } from "./api";
import type { Client, PriceLine } from "./conversations";

export type QuoteStatus = "pending" | "approved" | "rejected" | "auto_sent";
export type HoldReason =
  | "rate_limited"
  | "ask_always"
  | "careful_mode"
  | "total_too_high"
  | "price_mismatch"
  | "asks_owner"
  | "bad_reply";

export type QuoteListItem = {
  id: string;
  conversation_id: string;
  client: Client;
  client_message: string | null;
  draft_message: string;
  status: QuoteStatus;
  hold_reason: HoldReason | null;
  lines: PriceLine[];
  subtotal: number | null;
  created_at: string;
};

export type QuoteActionResult = {
  id: string;
  status: QuoteStatus;
  final_message: string | null;
  reviewed_at: string;
  subtotal: number | null;
};

export type Summary = {
  held_count: number;
  quotes_sent_today: number;
  orders_confirmed_today: number;
};

export type Changes = { messages: string; quotes: string; orders: string; held_ids: string[] };

export const quotesApi = {
  list: (status?: QuoteStatus) =>
    api.get<QuoteListItem[]>(status ? `/api/v1/quotes?status=${status}` : "/api/v1/quotes"),
  /** `lineTotals`: one per line, in order. Left out for a reply without a price. */
  approve: (id: string, message: string, lineTotals?: number[]) =>
    api.post<QuoteActionResult>(`/api/v1/quotes/${id}/approve`, {
      message,
      line_totals: lineTotals,
    }),
  reject: (id: string) => api.post<QuoteActionResult>(`/api/v1/quotes/${id}/reject`),
  summary: () => api.get<Summary>("/api/v1/summary"),
  changes: () => api.get<Changes>("/api/v1/summary/changes"),
};
