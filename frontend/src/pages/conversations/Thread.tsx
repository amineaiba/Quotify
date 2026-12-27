import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { LinkButton } from "../../components/Button";
import { Loading } from "../../components/PageState";
import { Slip } from "../../components/Slip";
import { ApiError } from "../../lib/api";
import { conversationsApi } from "../../lib/conversations";
import { ThreadHeader } from "./ThreadHeader";
import { ThreadMessages } from "./ThreadMessages";

export function Thread() {
  const { id } = useParams<{ id: string }>();

  const threadQuery = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => conversationsApi.get(id!),
    enabled: !!id,
  });

  if (threadQuery.isLoading) return <Loading />;

  if (threadQuery.isError) {
    const notFound = threadQuery.error instanceof ApiError && threadQuery.error.status === 404;
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm text-ink-2">
          {notFound ? "This conversation doesn't exist." : "Couldn't load this conversation."}
        </p>
        <LinkButton to="/inbox" variant="secondary" size="sm">
          Back to inbox
        </LinkButton>
      </div>
    );
  }

  if (!threadQuery.data) return null; // unreachable: covered by isLoading/isError above
  const thread = threadQuery.data;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <ThreadHeader client={thread.client} />
      <ThreadMessages messages={thread.messages} />
      {thread.latest_quote && (
        <div className="w-full max-w-md">
          <Slip lines={thread.latest_quote.lines} status={thread.latest_quote.status} />
        </div>
      )}
    </div>
  );
}
