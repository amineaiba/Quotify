import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { conversationsApi, type ConversationDetail } from "../../lib/conversations";
import { useUnsavedGuard } from "../../lib/useUnsavedGuard";

/** `id` belongs to this exact text: sending it again can never store or send it twice. */
type Draft = { id: string; text: string; sending?: boolean; error?: unknown };

export type Drafts = ReturnType<typeof useDrafts>;

/** A random UUID. `crypto.randomUUID` is missing when a phone opens the page over http. */
const newId = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) =>
    (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16),
  );

/** The unsent text of each chat. It lives above the chats, so it stays while moving between them. */
export function useDrafts() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({});
  useUnsavedGuard(Object.values(drafts).some((draft) => draft?.text.trim()), "/inbox");

  const set = (chatId: string, draft?: Draft) => setDrafts((all) => ({ ...all, [chatId]: draft }));

  async function send(chatId: string) {
    const draft = drafts[chatId];
    if (!draft || draft.sending) return;
    set(chatId, { ...draft, sending: true, error: undefined });
    try {
      const message = await conversationsApi.write(chatId, draft.id, draft.text.trim());
      queryClient.setQueryData<ConversationDetail>(
        ["conversation", chatId],
        (chat) =>
          chat && {
            ...chat,
            agent_paused: true,
            messages: [...chat.messages.filter(({ id }) => id !== message.id), message],
          },
      );
      set(chatId);
    } catch (error) {
      set(chatId, { ...draft, error });
    }
    // After a failure too: the message or the pause may be stored even if the answer was lost.
    for (const key of ["conversation", "conversations"]) queryClient.invalidateQueries({ queryKey: [key] });
  }

  return {
    get: (chatId: string) => drafts[chatId],
    write: (chatId: string, text: string) => set(chatId, text ? { id: newId(), text } : undefined),
    clear: (chatId: string) => set(chatId),
    send,
  };
}
