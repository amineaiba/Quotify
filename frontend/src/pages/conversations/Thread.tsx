import { useQuery } from "@tanstack/react-query";
import { BackLink } from "../../components/BackLink";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Slip } from "../../components/Slip";
import { ApiError } from "../../lib/api";
import { conversationsApi } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";
import { HeldNotice } from "./HeldNotice";
import { ThreadMessages } from "./ThreadMessages";

export function Thread({ id }: { id: string }) {
  const { t } = useI18n();
  const { data, error, refetch } = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => conversationsApi.get(id),
  });

  let body;
  if (error && !data) {
    body =
      error instanceof ApiError && error.status === 404 ? (
        <Empty title={t.inbox.notFound} />
      ) : (
        <LoadError error={error} onRetry={refetch} />
      );
  } else if (!data) {
    body = <Loading />;
  } else {
    body = (
      <>
        <header>
          <h2 className="text-xl font-semibold wrap-anywhere">
            <bdi>{data.client.name ?? data.client.phone_number}</bdi>
          </h2>
          {data.client.name && (
            <p className="text-sm text-ink-3">
              <bdi dir="ltr">{data.client.phone_number}</bdi>
            </p>
          )}
        </header>
        <ThreadMessages messages={data.messages} />
        {data.latest_quote && (
          <div className="w-full max-w-md self-end">
            <Slip lines={data.latest_quote.lines} status={data.latest_quote.status} />
          </div>
        )}
        {data.status === "held" && <HeldNotice conversationId={id} />}
      </>
    );
  }

  return (
    <article className="flex max-w-2xl flex-col gap-4">
      <BackLink to="/inbox" />
      {body}
    </article>
  );
}
