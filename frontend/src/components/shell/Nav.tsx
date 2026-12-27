import { useQuery } from "@tanstack/react-query";
import { NavLink, useLocation } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { paperClass } from "../../lib/styles";
import { Icon } from "./Icon";
import { PAGES } from "./pages";

/** A name of the collapsed sidebar: read by screen readers, seen on hover and focus. */
export const TOOLTIP =
  "lg:pointer-events-none lg:absolute lg:start-full lg:z-20 lg:ms-2 lg:rounded-lg lg:bg-ink lg:px-2.5 lg:py-1.5 lg:text-bg lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100";

/** One list: a bottom bar on phones, a column on large screens. */
export function Nav({ collapsed }: { collapsed: boolean }) {
  const { t } = useI18n();
  const onOrders = useLocation().pathname.startsWith("/orders");
  const { data } = useQuery({ queryKey: ["summary"], queryFn: quotesApi.summary });

  return (
    <nav aria-label={t.nav.main} className="flex lg:flex-col lg:gap-1">
      {PAGES.map(({ to, key, icon }) => (
        <NavLink
          key={to}
          to={to}
          className={`group relative min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs text-ink-3 -outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-accent lg:min-h-11 lg:flex-none lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-[15px] lg:text-ink-2 lg:hover:bg-surface-2 lg:aria-[current=page]:bg-surface ${collapsed ? "lg:justify-center" : "lg:justify-start"} ${key === "settings" || key === "orders" ? "hidden lg:flex" : "flex"} ${key === "quotes" && onOrders ? "max-lg:font-semibold max-lg:text-accent max-lg:[&>svg]:stroke-[2.2]" : ""}`}
        >
          <Icon path={icon} className="group-aria-[current=page]:stroke-[2.2]" />
          <span className={`whitespace-nowrap ${collapsed ? TOOLTIP : ""}`}>{t.nav[key]}</span>
          {key === "review" && !!data?.held_count && (
            <span
              className={`absolute start-1/2 top-1 ms-3 min-w-5 rounded-[3px] px-1 text-center text-xs leading-5 font-semibold ${collapsed ? "lg:start-auto lg:-end-2 lg:-top-1 lg:ms-0 lg:min-w-4 lg:text-[11px] lg:leading-4" : "lg:static lg:ms-auto"} ${paperClass.yellow}`}
            >
              {data.held_count}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
