import { api } from "./api";
import type { Client, QuoteSummary } from "./conversations";

export type OrderStatus = "confirmed" | "done" | "cancelled";

export type Order = {
  id: string;
  created_at: string;
  status: OrderStatus;
  client: Client;
  channel: "whatsapp";
  conversation_id: string;
  quote_id: string;
  quote: QuoteSummary;
};

export const ORDERS_KEY = ["orders"];

export const ordersApi = {
  list: () => api.get<Order[]>("/api/v1/orders"),
  setStatus: (id: string, status: OrderStatus, from_status: OrderStatus) =>
    api.patch<Order>(`/api/v1/orders/${id}`, { status, from_status }),
};
