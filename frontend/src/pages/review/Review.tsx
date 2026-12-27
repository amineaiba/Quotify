import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Loading, LoadError } from "../../components/PageState";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { HeldReply, type ReviewResult } from "./HeldReply";
import { ReplyQueue } from "./ReplyQueue";

/** `/review?reply=<quote id>` opens one held reply. */
export function Review() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [notice, setNotice] = useState<ReviewResult | null>(null);
  const { data, error, refetch } = useQuery({
    queryKey: ["quotes", "pending"],
    queryFn: () => quotesApi.list("pending"),
  });

  function done(result: ReviewResult) {
    setNotice(result);
    window.scrollTo(0, 0);
  }

  if (error && !data) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return <Loading />;

  const selected = data.find((reply) => reply.id === params.get("reply")) ?? data[0];

  return (
    <>
      <p role="status" className="pb-3 font-medium text-accent empty:hidden">
        {notice && t.review[notice.action](notice.client)}
      </p>
      {selected ? (
        <div className="flex flex-col lg:flex-row lg:gap-8">
          <ReplyQueue
            replies={data}
            selectedId={selected.id}
            onSelect={(id) => {
              setNotice(null);
              setParams({ reply: id }, { replace: true });
            }}
          />
          <div className="mx-auto w-full max-w-xl min-w-0 flex-1 xl:mx-0 xl:max-w-[70rem]">
            <HeldReply key={selected.id} reply={selected} onDone={done} />
          </div>
        </div>
      ) : (
        <Empty title={t.review.emptyTitle}>{t.review.emptyBody}</Empty>
      )}
    </>
  );
}
