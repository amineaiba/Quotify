import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { quotesApi } from "../../lib/quotes";
import { QuoteHistoryFilterTabs, type HistoryFilter } from "./QuoteHistoryFilterTabs";
import { QuoteHistoryList } from "./QuoteHistoryList";

export function QuoteHistory() {
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const quotesQuery = useQuery({
    queryKey: ["quotes", "history", filter],
    queryFn: () => quotesApi.list(filter === "all" ? undefined : filter),
  });

  // "all" still comes back from one endpoint that includes pending quotes —
  // those belong to the Review queue screen, not history, so drop them here.
  const rows = quotesQuery.data?.filter((quote) => quote.status !== "pending") ?? [];

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <QuoteHistoryFilterTabs active={filter} onChange={setFilter} />

      {quotesQuery.isLoading && <p className="text-sm text-ink-3">Loading…</p>}
      {quotesQuery.isError && (
        <p className="text-sm text-alert">Couldn't load quote history. Try reloading the page.</p>
      )}
      {quotesQuery.data && <QuoteHistoryList quotes={rows} />}
    </div>
  );
}
