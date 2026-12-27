import { NavLink } from "react-router-dom";
import { useI18n } from "../lib/i18n/I18nContext";

/** Phone only: quotes and orders share one place in the bottom bar. */
export function QuoteTabs() {
  const { t } = useI18n();
  return (
    <nav aria-label={t.orders.tabs} className="mb-3 flex border-b border-line lg:hidden">
      {(["quotes", "orders"] as const).map((key) => (
        <NavLink
          key={key}
          to={`/${key}`}
          className="-mb-px flex min-h-11 flex-1 items-center justify-center border-b-2 border-transparent font-medium text-ink-2 -outline-offset-2 aria-[current=page]:border-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent"
        >
          {t.nav[key]}
        </NavLink>
      ))}
    </nav>
  );
}
