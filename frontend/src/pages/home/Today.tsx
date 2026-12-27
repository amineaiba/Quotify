import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { Summary } from "../../lib/quotes";

export function Today({ summary }: { summary: Summary }) {
  const { t } = useI18n();
  const rows = [
    [t.home.sent, summary.quotes_sent_today, null],
    [t.home.confirmed, summary.orders_confirmed_today, "/orders"],
  ] as const;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.home.today}</h2>
      <dl className="divide-y divide-line rounded-xl bg-surface px-4">
        {rows.map(([label, count, to]) => (
          <div key={label} className="relative flex items-baseline justify-between gap-3 py-3">
            <dt className="text-ink-2">
              {to ? (
                // The whole row is the link.
                <Link to={to} className="font-medium text-accent after:absolute after:inset-0">
                  {label}
                </Link>
              ) : (
                label
              )}
            </dt>
            <dd className="text-3xl font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
