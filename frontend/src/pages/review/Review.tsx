import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Loading, LoadError } from "../../components/PageState";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { HeldReply } from "./HeldReply";
import { ReplyQueue } from "./ReplyQueue";

/** `/review?reply=<quote id>` opens one held reply. */
export function Review() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const detail = useRef<HTMLDivElement>(null);
  const isDone = useRef(false);
  const { data, error, refetch } = useQuery({
    queryKey: ["quotes", "pending"],
    queryFn: () => quotesApi.list("pending"),
  });

  const openId = params.get("reply");
  const selected = data?.find((reply) => reply.id === openId) ?? data?.[0];
  const selectedId = selected?.id;

  // Keeps this reply open when a newer one arrives, so an edited text is not replaced.
  useEffect(() => {
    if (selectedId && selectedId !== openId) setParams({ reply: selectedId }, { replace: true });
  }, [selectedId, openId, setParams]);

  // After a reply is handled, focus goes to the next one.
  useEffect(() => {
    if (!isDone.current) return;
    isDone.current = false;
    window.scrollTo(0, 0);
    detail.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [selectedId]);

  if (error && !data) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return <Loading />;

  return (
    <div ref={detail}>
      {selected ? (
        <div className="flex flex-col lg:flex-row lg:gap-8">
          <ReplyQueue
            replies={data}
            selectedId={selected.id}
            onSelect={(id) => id !== selected.id && setParams({ reply: id }, { replace: true })}
          />
          <div className="mx-auto w-full max-w-xl min-w-0 flex-1 xl:mx-0 xl:max-w-[70rem]">
            <HeldReply key={selected.id} reply={selected} onDone={() => (isDone.current = true)} />
          </div>
        </div>
      ) : (
        <Empty title={t.review.emptyTitle}>{t.review.emptyBody}</Empty>
      )}
    </div>
  );
}
