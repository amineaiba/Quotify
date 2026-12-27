import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Split } from "../../components/Split";
import { conversationsApi, type ConversationFilter } from "../../lib/conversations";
import { matches } from "../../lib/search";
import { useFirstShown } from "../../lib/useFirstShown";
import { ConversationsList } from "./ConversationsList";
import { Thread } from "./Thread";
import { useDrafts } from "./useDrafts";

/** `/inbox` is the list, `/inbox/:id` opens a chat. Large screens always show one. */
export function Conversations() {
  const { id } = useParams();
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["conversations", filter],
    queryFn: () => conversationsApi.list(filter),
  });
  const found = query.data?.filter(({ client }) => matches(search, client.name, client.phone_number));
  const first = useFirstShown(found);
  const currentId = id ?? first?.id;
  const drafts = useDrafts();

  return (
    <Split
      open={!!id}
      list={
        <ConversationsList
          conversations={found}
          error={query.error}
          onRetry={query.refetch}
          filter={filter}
          onFilter={setFilter}
          search={search}
          onSearch={setSearch}
          currentId={currentId}
        />
      }
    >
      {currentId && <Thread key={currentId} id={currentId} drafts={drafts} />}
    </Split>
  );
}
