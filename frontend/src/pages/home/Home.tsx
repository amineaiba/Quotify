import { useQuery } from "@tanstack/react-query";
import { LinkButton } from "../../components/Button";
import { Loading, LoadError } from "../../components/PageState";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";

export function Home() {
  const { t } = useI18n();
  const { data, error, refetch } = useQuery({ queryKey: ["summary"], queryFn: quotesApi.summary });

  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return <Loading />;

  return (
    <div className="flex flex-col items-start gap-5">
      <h2 className="text-xl">
        {data.held_count ? t.home.held(data.held_count) : t.home.nothingHeld}
      </h2>
      {data.held_count > 0 && (
        <LinkButton to="/review" variant="primary">
          {t.home.open}
        </LinkButton>
      )}
      <div className="flex flex-col gap-1 text-ink-2">
        <p>{t.home.sentToday(data.quotes_sent_today)}</p>
        <p>{t.home.confirmedToday(data.orders_confirmed_today)}</p>
      </div>
    </div>
  );
}
