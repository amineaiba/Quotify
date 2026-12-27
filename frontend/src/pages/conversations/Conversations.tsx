import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { conversationsApi, type ConversationFilter } from "../../lib/conversations";
import { ConversationsFilterTabs } from "./ConversationsFilterTabs";
import { ConversationsList } from "./ConversationsList";

export function Conversations() {
  const [filter, setFilter] = useState<ConversationFilter>("all");

  const conversationsQuery = useQuery({
    queryKey: ["conversations", filter],
    queryFn: () => conversationsApi.list(filter),
  });

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <ConversationsFilterTabs active={filter} onChange={setFilter} />

      {conversationsQuery.isLoading && <p className="text-sm text-ink-3">Loading…</p>}
      {conversationsQuery.isError && (
        <p className="text-sm text-alert">Couldn't load conversations. Try reloading the page.</p>
      )}
      {conversationsQuery.data && (
        <ConversationsList conversations={conversationsQuery.data} />
      )}
    </div>
  );
}
