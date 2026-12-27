import { Link } from "react-router-dom";
import { Row, RowList } from "../../components/Row";
import { ConversationStatusTag } from "../../components/Tag";
import type { ConversationSummary } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";

export function RecentConversations({ conversations }: { conversations: ConversationSummary[] }) {
  const { t, dateTime } = useI18n();
  if (!conversations.length) return null;
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.home.recent}</h2>
      <RowList label={t.home.recent}>
        {conversations.map((conversation) => (
          <Row
            key={conversation.id}
            to={`/inbox/${conversation.id}`}
            name={conversation.client.name ?? conversation.client.phone_number}
            date={
              conversation.last_message ? dateTime(conversation.last_message.created_at) : undefined
            }
            text={conversation.last_message?.content}
            tag={<ConversationStatusTag status={conversation.status} />}
          />
        ))}
      </RowList>
      <Link to="/inbox" className="flex min-h-11 w-fit items-center font-medium text-accent hover:underline">
        {t.home.allConversations}
      </Link>
    </section>
  );
}
