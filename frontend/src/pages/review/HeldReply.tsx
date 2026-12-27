import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../components/Button";
import { useConfirm } from "../../components/Confirm";
import { Slip } from "../../components/Slip";
import { useToast } from "../../components/Toast";
import { hasAmount, updateAmounts } from "../../lib/amounts";
import { useI18n } from "../../lib/i18n/I18nContext";
import { reducedMotion } from "../../lib/motion";
import { quotesApi, type QuoteListItem } from "../../lib/quotes";
import { useUnsavedGuard } from "../../lib/useUnsavedGuard";

/** Time for the page to tear off before the next reply shows. */
const TEAR_OFF_MS = 950;

/** `gone`: no longer waiting, so it was settled somewhere else. */
type HeldReplyProps = { reply: QuoteListItem; gone: boolean; onDone: () => void };

export function HeldReply({ reply, gone, onDone }: HeldReplyProps) {
  const { t, price, dateTime, errorText } = useI18n();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const hasPrice = reply.lines.length > 0;
  const clientName = reply.client.name ?? `\u2068${reply.client.phone_number}\u2069`;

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

  function finish(text: string) {
    toast({ text });
    onDone();
    queryClient.setQueryData<QuoteListItem[]>(["quotes", "pending"], (replies) =>
      replies?.filter(({ id }) => id !== reply.id),
    );
    for (const key of ["quotes", "summary", "conversations", "conversation"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  }

  const approve = useMutation({
    mutationFn: () => quotesApi.approve(reply.id, message, hasPrice ? filledTotals : undefined),
    onSuccess: () => setTimeout(
        () => finish(t.review.sentTo(clientName)),
        hasPrice && !reducedMotion() ? TEAR_OFF_MS : 0,
      ),
  });
  const reject = useMutation({
    mutationFn: () => quotesApi.reject(reply.id),
    onSuccess: () => finish(t.review.rejected(clientName)),
  });

  async function askReject() {
    const { rejectTitle, rejectText, reject: yes } = t.review;
    if (!(await confirm({ title: rejectTitle(clientName), text: rejectText, yes }))) return;
    approve.reset();
    reject.mutate();
  }

  const sending = approve.isPending || approve.isSuccess;
  const rejecting = reject.isPending || reject.isSuccess;
  const locked = sending || rejecting;
  const settled = gone && !locked;
  const edited =
    message !== reply.draft_message || reply.lines.some((line, i) => line.total !== totals[i]);
  useUnsavedGuard(edited && !approve.isSuccess && !reject.isSuccess);
  const error = approve.error ?? reject.error;

  let blocked: string | null = null;
  if (totals.some((value) => !value)) blocked = t.review.missingPrice;
  else if (!message.trim()) blocked = t.review.emptyMessage;
  else if (hasPrice && !hasAmount(message, total)) blocked = t.review.missingTotal(price(total));

  return (
    <article
      data-reply={reply.id}
      className={`flex flex-col gap-x-10 gap-y-5 ${
        hasPrice
          ? "xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[auto_auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_28rem]"
          : "max-w-xl"
      }`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 tabIndex={-1} className="text-xl font-semibold wrap-anywhere">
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
            disabled={locked || settled}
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
          readOnly={settled}
          onChange={(e) => setWritten({ message: e.target.value, totals: filledTotals })}
          className="field-sizing-content min-h-28 w-full resize-none rounded-2xl rounded-ee-sm border border-line-strong bg-surface px-4 py-3 leading-relaxed font-normal outline-none focus:border-accent focus:ring-3 focus:ring-accent/20"
        />
      </label>

      <div data-bar="actions" className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] -mx-4 -my-2 flex flex-col gap-2 bg-bg px-4 py-3 lg:static lg:my-0 lg:mx-0 lg:p-0">
        <p role="alert" className="text-sm font-medium text-alert empty:hidden">
          {settled ? t.review.settled : (blocked ?? (error && errorText(error)))}
        </p>
        {settled ? (
          <Button variant="primary" onClick={onDone}>
            {t.common.close}
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="primary"
              className="flex-1"
              disabled={rejecting || !!blocked}
              pending={sending && t.review.sending}
              onClick={() => {
                reject.reset();
                approve.mutate();
              }}
            >
              {hasPrice ? t.review.sendQuote : t.review.sendReply}
            </Button>
            <Button
              disabled={sending}
              pending={rejecting && t.review.rejecting}
              onClick={askReject}
            >
              {t.review.reject}
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}
