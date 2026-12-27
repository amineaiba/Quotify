import { useQuery } from "@tanstack/react-query";
import { LoadError, Loading } from "../../components/PageState";
import { conversationsApi } from "../../lib/conversations";
import { quotesApi } from "../../lib/quotes";
import { AgentOff } from "./AgentOff";
import { LatestQuotes } from "./LatestQuotes";
import { RecentConversations } from "./RecentConversations";
import { Today } from "./Today";
import { Waiting } from "./Waiting";

export function Home() {
  const summary = useQuery({ queryKey: ["summary"], queryFn: quotesApi.summary });
  const held = useQuery({ queryKey: ["quotes", "pending"], queryFn: () => quotesApi.list("pending") });
  const quotes = useQuery({ queryKey: ["quotes", "history", "all"], queryFn: () => quotesApi.list() });
  const chats = useQuery({
    queryKey: ["conversations", "all"],
    queryFn: () => conversationsApi.list("all"),
  });

  const failed = [summary, held, quotes, chats].find((query) => query.error && !query.data);
  if (failed) return <LoadError error={failed.error} onRetry={() => failed.refetch()} />;
  if (!summary.data || !held.data || !quotes.data || !chats.data) return <Loading />;

  return (
    <div className="flex max-w-7xl flex-col gap-8">
      <AgentOff />
      <div className="flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <Waiting replies={held.data} />
        <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start xl:flex xl:items-stretch">
          <Today summary={summary.data} />
          <RecentConversations conversations={chats.data.slice(0, 4)} />
          <LatestQuotes quotes={quotes.data.filter((quote) => quote.status !== "pending").slice(0, 4)} />
        </div>
      </div>
    </div>
  );
}
