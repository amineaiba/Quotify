import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import { quotesApi } from "../../lib/quotes";
import { useLiveUpdates } from "../../lib/useLiveUpdates";
import { QuoteTabs } from "../QuoteTabs";
import { Icon } from "./Icon";
import { PAGES } from "./pages";
import { Sidebar } from "./Sidebar";

const SETTINGS = PAGES[PAGES.length - 1];

/** Frame of every dashboard page: navigation and page title. */
export function AppShell() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const page = PAGES.find(({ to }) => pathname.startsWith(to));
  const title = page ? t.nav[page.key] : "Quotify";
  const { data } = useQuery({ queryKey: ["summary"], queryFn: quotesApi.summary });
  const held = data?.held_count ? `(${data.held_count}) ` : "";
  useLiveUpdates();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <title>{`${held}${title} | Quotify`}</title>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 lg:px-8">
        <header className="flex min-h-16 items-center justify-between gap-3 lg:min-h-20">
          <h1 className="text-2xl font-semibold lg:text-[1.75rem]">{title}</h1>
          <Link
            to={SETTINGS.to}
            aria-label={t.nav.settings}
            className="-me-2 grid size-11 place-items-center rounded-lg text-ink-2 lg:hidden"
          >
            <Icon path={SETTINGS.icon} />
          </Link>
        </header>
        {(page?.key === "quotes" || page?.key === "orders") && <QuoteTabs />}
        <main className="flex flex-1 flex-col pb-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
