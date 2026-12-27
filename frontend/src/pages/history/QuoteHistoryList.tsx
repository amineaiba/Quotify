import { Link } from "react-router-dom";
import { QuoteStatusTag } from "../../components/Tag";
import type { QuoteListItem } from "../../lib/quotes";
import { initials } from "../../lib/format";
import { useI18n } from "../../lib/i18n/I18nContext";

function QuoteRow({ quote }: { quote: QuoteListItem }) {
  const { price, dateTime } = useI18n();
  return (
    <Link
      to={`/inbox/${quote.conversation_id}`}
      className="flex items-center gap-3 border-b border-line px-4 py-3.5 last:border-b-0 hover:bg-surface-2"
    >
      <div className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-line bg-surface-2 text-[11px] font-semibold text-ink-2">
        {initials(quote.client.name, quote.client.phone_number)}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] font-semibold">
          {quote.client.name ?? quote.client.phone_number}
        </span>
        <span className="truncate text-xs text-ink-3">{quote.draft_message}</span>
      </div>
      <div className="flex flex-none flex-col items-end gap-1">
        <span className="tabular-nums text-[13px] font-semibold">
          {quote.subtotal !== null ? price(quote.subtotal) : "—"}
        </span>
        <QuoteStatusTag status={quote.status} />
      </div>
      <span className="hidden flex-none tabular-nums text-xs text-ink-3 sm:block">
        {dateTime(quote.created_at)}
      </span>
    </Link>
  );
}

export function QuoteHistoryList({ quotes }: { quotes: QuoteListItem[] }) {
  if (quotes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-[14px] border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
        <span className="text-sm font-medium text-ink-2">Nothing here</span>
        <span className="text-sm text-ink-3">Sent and reviewed quotes will show up here.</span>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-surface shadow-soft">
      {quotes.map((quote) => (
        <QuoteRow key={quote.id} quote={quote} />
      ))}
    </div>
  );
}
