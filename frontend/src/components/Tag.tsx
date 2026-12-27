import type { ReactNode } from "react";
import type { ConversationStatus } from "../lib/conversations";
import { useI18n } from "../lib/i18n/I18nContext";
import type { OrderStatus } from "../lib/orders";
import type { QuoteStatus } from "../lib/quotes";
import { orderPaper, paperClass, quotePaper, type Paper } from "../lib/styles";

/** Status tag cut from the paper of the quote book. */
export function Tag({ paper, children }: { paper: Paper; children: ReactNode }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-[3px] px-2 py-0.5 text-[13px] font-medium ${paperClass[paper]}`}
    >
      {children}
    </span>
  );
}

export function QuoteStatusTag({ status }: { status: QuoteStatus }) {
  const { t } = useI18n();
  return <Tag paper={quotePaper[status]}>{t.quote.status[status]}</Tag>;
}

export function OrderStatusTag({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  return <Tag paper={orderPaper[status]}>{t.orders.status[status]}</Tag>;
}

const CONVERSATION_PAPER: Record<ConversationStatus, Paper> = {
  held: "yellow",
  quoted: "blue",
  open: "plain",
};

export function ConversationStatusTag({ status }: { status: ConversationStatus }) {
  const { t } = useI18n();
  return <Tag paper={CONVERSATION_PAPER[status]}>{t.inbox.status[status]}</Tag>;
}
