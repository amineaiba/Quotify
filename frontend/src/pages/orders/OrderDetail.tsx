import { BackLink } from "../../components/BackLink";
import { Button, LinkButton } from "../../components/Button";
import { useConfirm } from "../../components/Confirm";
import { Slip } from "../../components/Slip";
import { OrderStatusTag } from "../../components/Tag";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { Order } from "../../lib/orders";
import { useOrderStatus } from "./useOrderStatus";

export function OrderDetail({ order }: { order: Order }) {
  const { t, dateTime } = useI18n();
  const confirm = useConfirm();
  const { change, pending } = useOrderStatus(order);
  const name = order.client.name ?? order.client.phone_number;
  const open = order.status === "confirmed";

  async function cancel() {
    const yes = await confirm({
      title: t.orders.cancelTitle(name),
      text: t.orders.cancelText,
      yes: t.orders.cancel,
      no: t.orders.keep,
    });
    if (yes) await change("cancelled");
  }

  return (
    <article className="flex max-w-md flex-col gap-4">
      <BackLink to="/orders" />
      <div className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold wrap-anywhere">
          <bdi>{name}</bdi>
        </h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <OrderStatusTag status={order.status} />
          <span className="text-sm text-ink-3">{t.orders.confirmedOn(dateTime(order.created_at))}</span>
        </p>
      </div>
      <Slip lines={order.quote.lines} status={order.quote.status} />
      <div className="flex flex-wrap gap-2">
        {/* One button in this place, so it keeps the focus when the status changes. */}
        <Button
          variant={open ? "primary" : "secondary"}
          className="flex-auto"
          pending={(pending === "done" || pending === "confirmed") && t.settings.saving}
          onClick={() => change(open ? "done" : "confirmed")}
        >
          {open ? t.orders.markDone : t.orders.reopen}
        </Button>
        {open && (
          <Button className="flex-auto text-alert" pending={pending === "cancelled" && t.settings.saving} onClick={cancel}>
            {t.orders.cancel}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkButton to={`/inbox/${order.conversation_id}`} className="flex-auto">
          {t.history.openChat}
        </LinkButton>
        <LinkButton to={`/quotes?quote=${order.quote_id}`} className="flex-auto">
          {t.orders.openQuote}
        </LinkButton>
      </div>
    </article>
  );
}
