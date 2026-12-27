import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/Button";
import type { ConversationDetail } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { Drafts } from "./useDrafts";

const MAX_LENGTH = 4096;

/** On a phone keyboard Enter is the only way to start a new line. */
const hasKeyboard = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

/** True once `until` is past, also when that happens while the chat is open. */
function useIsPast(until: string | null) {
  const end = until ? Date.parse(until) : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, end - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [end]);
  return end <= now;
}

/** At the end of the page, a growing box pushes the messages up instead of covering the newest. */
function useStayAtEnd() {
  const height = useRef(Infinity);
  useLayoutEffect(() => {
    const page = document.documentElement;
    if (scrollY + innerHeight >= height.current - 8) scrollTo(0, page.scrollHeight);
    height.current = page.scrollHeight;
  });
}

/** Where the owner writes to the client. */
export function Composer({ chat, drafts }: { chat: ConversationDetail; drafts: Drafts }) {
  const { t, errorText } = useI18n();
  const box = useRef<HTMLTextAreaElement>(null);
  const closed = useIsPast(chat.write_until);
  const [sent, setSent] = useState(false);
  useStayAtEnd();
  const draft = drafts.get(chat.id);
  const text = draft?.text ?? "";
  const over = text.trim().length - MAX_LENGTH;
  const canSend = !closed && !!text.trim() && over <= 0;

  // The answer was lost but the message was stored: it is in the chat, so not in the box.
  const isStored = !!draft && !draft.sending && chat.messages.some(({ id }) => id === draft.id);
  useEffect(() => {
    if (isStored) drafts.clear(chat.id);
  });

  async function send() {
    if (!canSend) return;
    // Keeps the phone keyboard open for the next message.
    box.current?.focus();
    await drafts.send(chat.id);
    setSent(true);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !hasKeyboard()) return;
    e.preventDefault();
    send();
  }

  return (
    <>
      <p role="alert" className="text-sm font-medium text-alert empty:hidden">
        {over > 0 ? t.inbox.tooLong(over) : draft?.error ? errorText(draft.error) : null}
      </p>
      <p role="status" className="sr-only">
        {sent && !draft && t.inbox.sent}
      </p>
      {closed && <p className="py-2 text-[15px] leading-relaxed text-ink-2">{t.inbox.closed}</p>}
      {/* Text typed before the chat closed can still be copied. */}
      {(!closed || text) && (
        <div className="flex items-end gap-2">
          <textarea
            ref={box}
            dir="auto"
            rows={1}
            aria-label={t.inbox.write}
            placeholder={t.inbox.write}
            value={text}
            readOnly={closed || draft?.sending}
            onChange={(e) => {
              setSent(false);
              drafts.write(chat.id, e.target.value);
            }}
            onKeyDown={onKeyDown}
            className="field-sizing-content max-h-40 min-h-12 min-w-0 flex-1 resize-none rounded-2xl rounded-ee-sm border border-line-strong bg-surface px-4 py-2.5 text-base leading-relaxed outline-none focus:border-accent focus:ring-3 focus:ring-accent/20"
          />
          {!closed && (
            <Button variant="primary" disabled={!canSend} pending={!!draft?.sending && t.inbox.sending} onClick={send}>
              {draft?.error ? t.common.retry : t.inbox.send}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
