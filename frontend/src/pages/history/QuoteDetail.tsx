import { BackLink } from "../../components/BackLink";
import { LinkButton } from "../../components/Button";
import { Slip } from "../../components/Slip";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { QuoteListItem } from "../../lib/quotes";

export function QuoteDetail({ quote }: { quote: QuoteListItem }) {
  const { t } = useI18n();
  return (
    <article className="flex max-w-md flex-col gap-4">
      <BackLink to="/quotes" />
      <h2 className="text-xl font-semibold wrap-anywhere">
        <bdi>{quote.client.name ?? quote.client.phone_number}</bdi>
      </h2>
      {quote.client_message && (
        <blockquote
          dir="auto"
          aria-label={t.review.clientMessage}
          className="w-fit max-w-full rounded-2xl rounded-ss-sm bg-surface px-4 py-3 leading-relaxed whitespace-pre-line wrap-anywhere"
        >
          {quote.client_message}
        </blockquote>
      )}
      <Slip lines={quote.lines} status={quote.status} date={quote.created_at} />
      <LinkButton to={`/inbox/${quote.conversation_id}`} className="mt-2">
        {t.history.openChat}
      </LinkButton>
    </article>
  );
}
