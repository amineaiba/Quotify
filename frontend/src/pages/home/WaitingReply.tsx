import { LinkButton } from "../../components/Button";
import { Slip } from "../../components/Slip";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { QuoteListItem } from "../../lib/quotes";

export function WaitingReply({ reply }: { reply: QuoteListItem }) {
  const { t, dateTime } = useI18n();
  const hasPrice = reply.lines.length > 0;

  return (
    <li className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="truncate text-lg font-semibold">
          <bdi>{reply.client.name ?? reply.client.phone_number}</bdi>
        </h3>
        {!hasPrice && (
          <time dateTime={reply.created_at} className="shrink-0 text-sm text-ink-3">
            {dateTime(reply.created_at)}
          </time>
        )}
      </div>
      {reply.client_message && (
        <p dir="auto" className="line-clamp-2 w-fit max-w-full rounded-2xl rounded-ss-sm bg-surface px-4 py-2.5 wrap-anywhere">
          {reply.client_message}
        </p>
      )}
      {hasPrice ? (
        <Slip lines={reply.lines} status={reply.status} date={reply.created_at} />
      ) : (
        <p dir="auto" className="line-clamp-4 rounded-2xl rounded-ee-sm border-2 border-dashed border-line-strong px-4 py-3 text-ink-2">
          {reply.draft_message}
        </p>
      )}
      <LinkButton to={`/review?reply=${reply.id}`} variant="primary">
        {t.inbox.review}
      </LinkButton>
    </li>
  );
}
