import { LinkButton } from "../../components/Button";
import type { Client } from "../../lib/conversations";

export function ThreadHeader({ client }: { client: Client }) {
  return (
    <div className="flex items-center gap-3.5">
      <LinkButton to="/inbox" size="sm">
        Back
      </LinkButton>
      <div className="flex min-w-0 flex-col">
        <h2 className="truncate font-semibold">{client.name ?? client.phone_number}</h2>
        <bdi className="truncate text-sm text-ink-3">{client.phone_number}</bdi>
      </div>
    </div>
  );
}
