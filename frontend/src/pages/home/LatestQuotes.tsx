import { Link } from "react-router-dom";
import { Row, RowList } from "../../components/Row";
import { QuoteStatusTag } from "../../components/Tag";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { QuoteListItem } from "../../lib/quotes";

export function LatestQuotes({ quotes }: { quotes: QuoteListItem[] }) {
  const { t, price, dateTime } = useI18n();
  if (!quotes.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.home.latest}</h2>
      <RowList label={t.home.latest}>
        {quotes.map((quote) => (
          <Row
            key={quote.id}
            to={`/quotes?quote=${quote.id}`}
            name={quote.client.name ?? quote.client.phone_number}
            date={dateTime(quote.created_at)}
            tag={<QuoteStatusTag status={quote.status} />}
            amount={quote.subtotal === null ? null : price(quote.subtotal)}
          />
        ))}
      </RowList>
      <Link to="/quotes" className="flex min-h-11 w-fit items-center font-medium text-accent hover:underline">
        {t.home.allQuotes}
      </Link>
    </section>
  );
}
