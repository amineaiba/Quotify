import { useEffect, useRef } from "react";
import { useI18n } from "../../lib/i18n/I18nContext";
import { useRowMotion } from "../../lib/motion";
import type { QuoteListItem } from "../../lib/quotes";

type ReplyQueueProps = {
  replies: QuoteListItem[];
  selectedId: string;
  onSelect: (id: string) => void;
};

/** Held replies: a row to swipe on phones, a list beside the reply on large screens. */
export function ReplyQueue({ replies, selectedId, onSelect }: ReplyQueueProps) {
  const { t, price } = useI18n();
  const list = useRowMotion();
  const selectedRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selectedId]);

  return (
    <ul
      ref={list}
      aria-label={t.review.queue}
      className={`-mx-4 gap-2 overflow-x-auto px-4 pt-1 pb-4 lg:mx-0 lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:self-start lg:overflow-visible lg:p-0 ${
        replies.length > 1 ? "flex" : "hidden"
      }`}
    >
      {replies.map((reply) => (
        <li
          key={reply.id}
          ref={reply.id === selectedId ? selectedRef : undefined}
          className="shrink-0"
        >
          <button
            type="button"
            aria-current={reply.id === selectedId}
            onClick={() => onSelect(reply.id)}
            className="flex w-40 flex-col gap-0.5 rounded-lg border-2 border-transparent bg-surface-3 px-3 py-2.5 text-start hover:bg-surface aria-[current=true]:border-accent aria-[current=true]:bg-surface lg:w-full lg:px-4 lg:py-3"
          >
            <span className="w-full truncate font-medium">
              <bdi>{reply.client.name ?? reply.client.phone_number}</bdi>
            </span>
            {reply.client_message && (
              <span dir="auto" className="hidden w-full truncate text-sm text-ink-3 lg:block">
                {reply.client_message}
              </span>
            )}
            <span className="text-sm text-ink-2 tabular-nums">
              {reply.subtotal === null ? t.review.noPrice : price(reply.subtotal)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
