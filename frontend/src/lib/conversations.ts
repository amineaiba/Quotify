import { api } from "./api";
import type { QuoteStatus } from "./quotes";

export type Sender = "client" | "agent" | "staff";
export type ConversationStatus = "held" | "quoted" | "open";
export type ConversationFilter = "all" | ConversationStatus;

export type Client = { name: string | null; phone_number: string };

export type LastMessage = { content: string; sender: Sender; created_at: string };

export type ConversationSummary = {
  id: string;
  channel: "whatsapp";
  client: Client;
  last_message: LastMessage | null;
  status: ConversationStatus;
  agent_paused: boolean;
  total: number | null;
};

export type Message = { id: string; sender: Sender; content: string; created_at: string };

export type PriceLine = {
  item_id: string;
  name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  applied_min_qty: number;
  total: number;
};

export type QuoteSummary = {
  status: QuoteStatus;
  lines: PriceLine[];
  subtotal: number;
};

export type ConversationDetail = {
  id: string;
  channel: "whatsapp";
  client: Client;
  status: ConversationStatus;
  agent_paused: boolean;
  /** WhatsApp refuses free text after this. Null when the client never wrote. */
  write_until: string | null;
  messages: Message[];
  latest_quote: QuoteSummary | null;
};

export const conversationsApi = {
  list: (filter: ConversationFilter) =>
    api.get<ConversationSummary[]>(
      filter === "all" ? "/api/v1/conversations" : `/api/v1/conversations?status=${filter}`,
    ),
  get: (id: string) => api.get<ConversationDetail>(`/api/v1/conversations/${id}`),
  setPaused: (id: string, paused: boolean) =>
    api.patch<ConversationDetail>(`/api/v1/conversations/${id}`, { agent_paused: paused }),
  /** The same `messageId` is never sent twice. */
  write: (id: string, messageId: string, content: string) =>
    api.post<Message>(`/api/v1/conversations/${id}/messages`, { id: messageId, content }),
};
