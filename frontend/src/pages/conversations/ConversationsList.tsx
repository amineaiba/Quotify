import { LinkButton } from "../../components/Button";
import { Filters } from "../../components/Filters";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Row, RowList } from "../../components/Row";
import { Search } from "../../components/Search";
import { ConversationStatusTag, Tag } from "../../components/Tag";
import { useAgentOn } from "../../lib/business";
import type { ConversationFilter, ConversationSummary } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";

type ListProps = {
  conversations?: ConversationSummary[];
  error: unknown;
  onRetry: () => void;
  filter: ConversationFilter;
  onFilter: (filter: ConversationFilter) => void;
  search: string;
  onSearch: (search: string) => void;
  currentId?: string;
};

export function ConversationsList({ conversations, error, onRetry, ...props }: ListProps) {
  const { t, price, dateTime } = useI18n();
  const agentOn = useAgentOn();

  return (
    <>
      <Search label={t.inbox.search} value={props.search} onChange={props.onSearch} />
      <Filters
        label={t.inbox.filter}
        active={props.filter}
        onChange={props.onFilter}
        options={[
          { value: "all", label: t.inbox.all },
          { value: "held", label: t.inbox.status.held },
          { value: "quoted", label: t.inbox.status.quoted },
        ]}
      />
      {error && !conversations ? (
        <LoadError error={error} onRetry={onRetry} />
      ) : !conversations ? (
        <Loading />
      ) : conversations.length ? (
        <div className="shrink-0">
          <RowList label={t.nav.messages}>
            {conversations.map((conversation) => (
              <Row
                key={conversation.id}
                to={`/inbox/${conversation.id}`}
                current={conversation.id === props.currentId}
                waiting={conversation.status === "held"}
                name={conversation.client.name ?? conversation.client.phone_number}
                date={
                  conversation.last_message
                    ? dateTime(conversation.last_message.created_at)
                    : undefined
                }
                text={conversation.last_message?.content ?? t.inbox.noMessages}
                tag={
                  <span className="flex flex-wrap gap-1.5">
                    <ConversationStatusTag status={conversation.status} />
                    {agentOn && conversation.agent_paused && <Tag paper="pink">{t.inbox.paused}</Tag>}
                  </span>
                }
                amount={conversation.total === null ? null : price(conversation.total)}
              />
            ))}
          </RowList>
        </div>
      ) : props.search ? (
        <Empty title={t.common.noMatch(props.search)} />
      ) : (
        <Empty title={t.inbox.emptyTitle}>
          <p className="mb-5">{t.inbox.emptyBody}</p>
          <LinkButton to="/catalog">{t.inbox.emptyAction}</LinkButton>
        </Empty>
      )}
    </>
  );
}
