import { useQuery } from "@tanstack/react-query";
import { LinkButton } from "../../components/Button";
import { meApi } from "../../lib/business";
import { useI18n } from "../../lib/i18n/I18nContext";
import { paperClass } from "../../lib/styles";

export function AgentOff() {
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ["me"], queryFn: meApi.get });
  if (!data || data.agent_enabled) return null;

  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 ${paperClass.pink}`}>
      <p>
        <span className="block font-semibold">{t.home.agentOffTitle}</span>
        {t.settings.agentOff}
      </p>
      <LinkButton to="/settings" className="border-on-copy/40 hover:bg-surface/40">
        {t.home.agentOffAction}
      </LinkButton>
    </div>
  );
}
