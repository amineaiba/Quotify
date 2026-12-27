import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Slip } from "../../components/Slip";
import { hasAmount, updateAmounts } from "../../lib/amounts";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi, type QuoteListItem } from "../../lib/quotes";

/** Time for the page to tear off before the next reply shows. */
const TEAR_OFF_MS = 950;

export type ReviewResult = { action: "sentTo" | "rejected"; client: string };

type HeldReplyProps = { reply: QuoteListItem; onDone: (result: ReviewResult) => void };

export function HeldReply({ reply, onDone }: HeldReplyProps) {
  const { t, price, dateTime, errorText } = useI18n();
  const queryClient = useQueryClient();
  const hasPrice = reply.lines.length > 0;
  const clientName = reply.client.name ?? reply.client.phone_number;

  const [totals, setTotals] = useState<(number | null)[]>(reply.lines.map((line) => line.total));
  // The last text the owner wrote and the prices it was written with. The message is always
  // built from these, so half-typed prices never leave a trace in it.
  const [written, setWritten] = useState({
    message: reply.draft_message,
    totals: reply.lines.map((line) => line.total),
  });
  const filledTotals = totals.map((total, i) => total || written.totals[i]);
  const total = filledTotals.reduce((sum, value) => sum + value, 0);
  const message = hasPrice
    ? updateAmounts(written.message, written.totals, filledTotals)
    : written.message;

  function finish(action: ReviewResult["action"]) {
    onDone({ action, client: clientName });
    for (const key of ["quotes", "summary", "conversations", "conversation"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  }

  const approve = useMutation({
    mutationFn: () => quotesApi.approve(reply.id, message, hasPrice ? filledTotals : undefined),
    onSuccess: () => setTimeout(() => finish("sentTo"), hasPrice ? TEAR_OFF_MS : 0),
  });
  const reject = useMutation({
    mutationFn: () => quotesApi.reject(reply.id),
    onSuccess: () => finish("rejected"),
  });

  const locked = approve.isPending || approve.isSuccess || reject.isPending || reject.isSuccess;
  const error = approve.error ?? reject.error;

  let blocked: string | null = null;
  if (totals.some((value) => !value)) blocked = t.review.missingPrice;
  else if (!message.trim()) blocked = t.review.emptyMessage;
  else if (hasPrice && !hasAmount(message, total)) blocked = t.review.missingTotal(price(total));

  return (
    <article
      className={`flex flex-col gap-x-10 gap-y-5 ${
        hasPrice
          ? "xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[auto_auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_28rem]"
          : "max-w-xl"
      }`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-xl font-semibold wrap-anywhere">
            <bdi>{clientName}</bdi>
          </h2>
          {!hasPrice && (
            <time dateTime={reply.created_at} className="text-sm text-ink-3">
              {dateTime(reply.created_at)}
            </time>
          )}
        </div>
        {reply.client_message && (
          <blockquote
            dir="auto"
            aria-label={t.review.clientMessage}
            className="w-fit max-w-full rounded-2xl rounded-ss-sm bg-surface px-4 py-3 leading-relaxed whitespace-pre-line wrap-anywhere"
          >
            {reply.client_message}
          </blockquote>
        )}
        <p className="text-[15px] leading-relaxed text-ink-2">
          {t.review.reason[reply.hold_reason ?? "unknown"]}
        </p>
      </div>

      {hasPrice && (
        <div className="xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:[&_.slip-page]:min-h-[30rem]">
          <Slip
            lines={reply.lines}
            status={approve.isSuccess ? "approved" : "pending"}
            date={reply.created_at}
            totals={totals}
            disabled={locked}
            torn={approve.isSuccess}
            onTotalChange={(index, value) =>
              setTotals(totals.map((old, i) => (i === index ? value : old)))
            }
          />
        </div>
      )}

      <label className="flex flex-col gap-2 font-medium">
        {t.review.reply}
        <textarea
          dir="auto"
          value={message}
          disabled={locked}
          onChange={(e) => setWritten({ message: e.target.value, totals: filledTotals })}
          className="field-sizing-content min-h-28 w-full resize-none rounded-2xl rounded-ee-sm border border-line-strong bg-surface px-4 py-3 leading-relaxed font-normal outline-none focus:border-accent focus:ring-3 focus:ring-accent/20"
        />
      </label>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] -mx-4 -my-2 flex flex-col gap-2 bg-bg px-4 py-3 lg:static lg:my-0 lg:mx-0 lg:p-0">
        <p role="alert" className="text-sm font-medium text-alert empty:hidden">
          {blocked ?? (error && errorText(error))}
        </p>
        <div className="flex gap-2">
          <Button
            variant="primary"
            className="flex-1"
            disabled={locked || !!blocked}
            onClick={() => approve.mutate()}
          >
            {approve.isPending
              ? t.review.sending
              : hasPrice
                ? t.review.sendQuote
                : t.review.sendReply}
          </Button>
          <Button
            disabled={locked}
            onClick={() => window.confirm(t.review.confirmReject) && reject.mutate()}
          >
            {t.review.reject}
          </Button>
        </div>
      </div>
    </article>
  );
}
