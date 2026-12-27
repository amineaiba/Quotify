import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useToast } from "../../components/Toast";
import { ApiError } from "../../lib/api";
import { useI18n } from "../../lib/i18n/I18nContext";
import { ORDERS_KEY, ordersApi, type Order, type OrderStatus } from "../../lib/orders";

export function useOrderStatus(order: Order) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { id } = useParams();
  const [pending, setPending] = useState<OrderStatus | null>(null);

  async function save(status: OrderStatus, from: OrderStatus) {
    try {
      const saved = await ordersApi.setStatus(order.id, status, from);
      queryClient.setQueryData<Order[]>(ORDERS_KEY, (orders) =>
        orders?.map((other) => (other.id === saved.id ? saved : other)),
      );
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      return true;
    } catch (error) {
      const changed = error instanceof ApiError && error.status === 409;
      if (changed) await queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
      toast({ tone: "error", text: changed ? t.orders.changed : errorText(error) });
      return false;
    }
  }

  async function change(status: OrderStatus) {
    const from = order.status;
    const name = order.client.name ?? order.client.phone_number;
    // Large screens show the first order at /orders: keep this one open after the change.
    if (!id) navigate(`/orders/${order.id}`, { replace: true });
    setPending(status);
    if (await save(status, from)) {
      toast({
        text: t.orders.changedTo[status](name),
        action: { label: t.common.undo, onClick: () => save(from, status) },
      });
    }
    setPending(null);
  }

  return { change, pending };
}
