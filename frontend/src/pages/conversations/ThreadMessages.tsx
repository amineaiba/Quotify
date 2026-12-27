import type { Message } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";

/** Module level, so it runs once when a message becomes the newest one. */
const show = (element: HTMLElement | null) => element?.scrollIntoView({ block: "nearest" });

export function ThreadMessages({ messages }: { messages: Message[] }) {
  const { t, dateTime } = useI18n();
  if (!messages.length) return <p className="text-ink-3">{t.inbox.noMessages}</p>;

  return (
    <ol className="flex flex-col gap-3">
      {messages.map((message, index) => (
        <li
          key={message.id}
          ref={index === messages.length - 1 ? show : undefined}
          className={`w-fit max-w-[86%] scroll-mb-20 rounded-2xl px-4 py-2.5 lg:scroll-mb-4 ${
            message.sender === "client"
              ? "self-start rounded-ss-sm bg-surface"
              : "self-end rounded-ee-sm bg-copy-blue text-on-copy"
          }`}
        >
          <p dir="auto" className="leading-relaxed whitespace-pre-line wrap-anywhere">
            {message.content}
          </p>
          <time dateTime={message.created_at} className="mt-1 block text-end text-xs opacity-75">
            {dateTime(message.created_at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
