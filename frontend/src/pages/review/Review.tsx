import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Loading, LoadError } from "../../components/PageState";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi, type QuoteListItem } from "../../lib/quotes";
import { HeldReply } from "./HeldReply";
import { ReplyQueue } from "./ReplyQueue";

/** `/review?reply=<quote id>` opens one held reply. */
export function Review() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const detail = useRef<HTMLDivElement>(null);
  const isDone = useRef(false);
  const { data, error, refetch, isFetching, isFetchedAfterMount } = useQuery({
    queryKey: ["quotes", "pending"],
    queryFn: () => quotesApi.list("pending"),
  });

  const openId = params.get("reply");
  const listed = data?.find((reply) => reply.id === openId);
  // A reply settled elsewhere stays on screen, with what was typed, until the owner moves on.
  const [shown, setShown] = useState<QuoteListItem>();
  // By id: the owner's own action closes it before the list has dropped it.
  const [closed, setClosed] = useState<string>();
  const gone = !listed && openId !== closed && shown?.id === openId;
  const selected = listed ?? (gone ? shown : data?.[0]);
  if (selected !== shown) setShown(selected);
  const selectedId = selected?.id;
  const close = () => {
    isDone.current = true;
    setClosed(selectedId);
  };
  // An old list may not have the linked reply yet: wait before choosing another.
  const looking = !!openId && !listed && !gone && isFetching && !isFetchedAfterMount;

  // Keeps this reply open when a newer one arrives, so an edited text is not replaced.
  useEffect(() => {
    if (!looking && selectedId && selectedId !== openId) setParams({ reply: selectedId }, { replace: true });
  }, [looking, selectedId, openId, setParams]);

  // After a reply is handled, focus goes to the next one.
  useEffect(() => {
    if (!isDone.current) return;
    isDone.current = false;
    window.scrollTo(0, 0);
    detail.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [selectedId]);

  if (error && !data) return <LoadError error={error} onRetry={refetch} />;
  if (!data || looking) return <Loading />;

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
            <HeldReply key={selected.id} reply={selected} gone={gone} onDone={close} />
          </div>
        </div>
      ) : (
        <Empty title={t.review.emptyTitle}>{t.review.emptyBody}</Empty>
      )}
    </div>
  );
}
