import { useQuery } from "@tanstack/react-query";
import { LinkButton } from "../../components/Button";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";

/** The reply the client has not received yet, with the way to review it. */
export function HeldNotice({ conversationId }: { conversationId: string }) {
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ["quotes", "pending"], queryFn: () => quotesApi.list("pending") });
  const reply = data?.find((item) => item.conversation_id === conversationId);

  return (
    <div data-reply={reply?.id} className="flex w-full max-w-md flex-col gap-3 self-end rounded-2xl rounded-ee-sm border-2 border-dashed border-line-strong p-4">
      <p className="font-medium">{t.inbox.heldReply}</p>
      {reply && (
        <p dir="auto" className="line-clamp-4 leading-relaxed whitespace-pre-line text-ink-2">
          {reply.draft_message}
        </p>
      )}
      <LinkButton to={reply ? `/review?reply=${reply.id}` : "/review"} variant="primary">
        {t.inbox.review}
      </LinkButton>
    </div>
  );
}
