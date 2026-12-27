import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LinkButton } from "../../components/Button";
import { Filters } from "../../components/Filters";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Row, RowList } from "../../components/Row";
import { Search } from "../../components/Search";
import { Split } from "../../components/Split";
import { QuoteStatusTag } from "../../components/Tag";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { matches } from "../../lib/search";
import { useFirstShown } from "../../lib/useFirstShown";
import { QuoteDetail } from "./QuoteDetail";

type HistoryFilter = "all" | "auto_sent" | "approved" | "rejected";

/** `/quotes?quote=<id>` opens one quote. */
export function QuoteHistory() {
  const { t, price, dateTime } = useI18n();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [search, setSearch] = useState("");
  const { data, error, refetch } = useQuery({
    queryKey: ["quotes", "history", filter],
    queryFn: () => quotesApi.list(filter === "all" ? undefined : filter),
  });

  // Held replies belong to the review page, not to history.
  const quotes = data?.filter(
    ({ status, client, lines }) =>
      status !== "pending" &&
      matches(search, client.name, client.phone_number, ...lines.map((line) => line.name)),
  );
  const openId = params.get("quote");
  const first = useFirstShown(quotes);
  const selected = quotes?.find((quote) => quote.id === openId) ?? first;

  const list = (
    <>
      <Search label={t.history.search} value={search} onChange={setSearch} />
      <Filters
        label={t.history.filter}
        active={filter}
        onChange={(value) => {
          setFilter(value);
          setParams({}, { replace: true });
        }}
        options={[
          { value: "all", label: t.history.all },
          { value: "auto_sent", label: t.quote.status.auto_sent },
          { value: "approved", label: t.quote.status.approved },
          { value: "rejected", label: t.quote.status.rejected },
        ]}
      />
      {error && !data ? (
        <LoadError error={error} onRetry={refetch} />
      ) : !quotes ? (
        <Loading />
      ) : !quotes.length && search ? (
        <Empty title={t.common.noMatch(search)} />
      ) : !quotes.length ? (
        <Empty title={t.history.emptyTitle}>
          <p className="mb-5">{t.history.emptyBody}</p>
          <LinkButton to="/inbox">{t.home.allConversations}</LinkButton>
        </Empty>
      ) : (
        <div className="shrink-0">
          <RowList label={t.nav.quotes}>
            {quotes.map((quote) => (
              <Row
                key={quote.id}
                to={`/quotes?quote=${quote.id}`}
                current={quote.id === selected?.id}
                name={quote.client.name ?? quote.client.phone_number}
                date={dateTime(quote.created_at)}
                tag={<QuoteStatusTag status={quote.status} />}
                amount={quote.subtotal === null ? null : price(quote.subtotal)}
              />
            ))}
          </RowList>
        </div>
      )}
    </>
  );

  return (
    <Split list={list} open={!!openId && !!selected}>
      {selected && <QuoteDetail quote={selected} />}
    </Split>
  );
}
