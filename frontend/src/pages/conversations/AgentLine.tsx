import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { useAgentOn } from "../../lib/business";
import { conversationsApi } from "../../lib/conversations";
import { useI18n } from "../../lib/i18n/I18nContext";

/** Says if the agent answers this client, and switches it. */
export function AgentLine({ id, paused }: { id: string; paused: boolean }) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const agentOn = useAgentOn();
  const change = useMutation({
    mutationFn: () => conversationsApi.setPaused(id, !paused),
    onSuccess: (chat) => {
      queryClient.setQueryData(["conversation", id], chat);
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
    onError: (error) => toast({ text: errorText(error), tone: "error" }),
  });
  const quiet = "border-transparent text-accent font-semibold";

  return (
    <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
      <p role="status" className="text-ink-2">
        {!agentOn ? t.inbox.offEverywhere : paused ? t.inbox.pausedHere : t.inbox.runningHere}
      </p>
      {agentOn ? (
        <Button
          size="sm"
          className={`-me-3.5 ${quiet}`}
          pending={change.isPending && (paused ? t.inbox.resuming : t.inbox.pausing)}
          onClick={() => change.mutate()}
        >
          {paused ? t.inbox.resume : t.inbox.pause}
        </Button>
      ) : (
        <Link to="/settings" className="flex min-h-11 items-center font-semibold text-accent hover:underline">
          {t.nav.settings}
        </Link>
      )}
    </div>
  );
}
