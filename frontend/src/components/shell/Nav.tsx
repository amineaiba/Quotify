import { useQuery } from "@tanstack/react-query";
import { NavLink } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { paperClass } from "../../lib/styles";
import { PAGES } from "./pages";

/** One list: a bottom bar on phones, a column on large screens. */
export function Nav() {
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ["summary"], queryFn: quotesApi.summary });

  return (
    <nav aria-label={t.nav.main} className="flex lg:flex-col lg:gap-1">
      {PAGES.map(({ to, key, icon }) => (
        <NavLink
          key={to}
          to={to}
          className="group relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs text-ink-3 -outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-accent lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-[15px] lg:text-ink-2 lg:hover:bg-surface-2 lg:aria-[current=page]:bg-surface"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6 shrink-0 fill-none stroke-current stroke-[1.8] group-aria-[current=page]:stroke-[2.2] lg:size-5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={icon} />
          </svg>
          <span>{t.nav[key]}</span>
          {key === "review" && !!data?.held_count && (
            <span
              className={`absolute start-1/2 top-1.5 ms-2 min-w-5 rounded-[3px] px-1 text-center text-xs leading-5 font-semibold lg:static lg:mt-0 lg:ms-auto ${paperClass.yellow}`}
            >
              {data.held_count}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
