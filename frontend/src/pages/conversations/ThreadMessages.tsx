import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import type { Message } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";

export function ThreadMessages({ messages }: { messages: Message[] }) {
  const { t, dateTime } = useI18n();
  const list = useRef<HTMLOListElement>(null);
  const newest = useRef<Element>(null);
  const [unseen, setUnseen] = useState(false);
  const last = messages.at(-1);
  const lastId = last?.id;
  const isMine = last?.sender === "staff";
  const show = () => list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });

  // Follows the owner's own message, or a new one when the reader could see the one before it.
  useLayoutEffect(() => {
    const before = newest.current;
    newest.current = list.current?.lastElementChild ?? null;
    if (!isMine && before && before.getBoundingClientRect().bottom > innerHeight) setUnseen(true);
    else show();
  }, [lastId, isMine]);

  useEffect(() => {
    if (!unseen || !newest.current) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setUnseen(false));
    watch.observe(newest.current);
    return () => watch.disconnect();
  }, [unseen, lastId]);

  if (!messages.length) return <p className="text-ink-3">{t.inbox.noMessages}</p>;

  return (
    <>
      <ol ref={list} className="flex flex-col gap-3">
        {messages.map((message) => (
          <li
            key={message.id}
            className={`w-fit max-w-[86%] scroll-mb-52 rounded-2xl px-4 py-2.5 lg:scroll-mb-36 ${
              message.sender === "client"
                ? "self-start rounded-ss-sm bg-surface"
                : `self-end rounded-ee-sm ${message.sender === "staff" ? "bg-accent text-accent-on" : "bg-copy-blue text-on-copy"}`
            }`}
          >
            <p dir="auto" className="leading-relaxed whitespace-pre-line wrap-anywhere">
              {message.content}
            </p>
            <p className="mt-1 flex flex-wrap justify-end gap-x-2 text-xs">
              {message.sender !== "client" && (
                <span className="font-semibold">{t.inbox[message.sender === "staff" ? "you" : "agent"]}</span>
              )}
              <time dateTime={message.created_at} className="opacity-75">
                {dateTime(message.created_at)}
              </time>
            </p>
          </li>
        ))}
      </ol>
      {unseen && (
        <Button size="sm" className="sticky bottom-52 z-1 self-center bg-surface shadow-md lg:bottom-36" onClick={show}>
          {t.inbox.newMessage}
        </Button>
      )}
    </>
  );
}
