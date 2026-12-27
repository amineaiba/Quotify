import { Outlet, useLocation } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import { Logo } from "../Logo";
import { Nav } from "./Nav";
import { PAGES } from "./pages";
import { Settings, type ThemeProps } from "./Settings";

/** Frame of every dashboard page: navigation, page title, language, theme and log out. */
export function AppShell(themeProps: ThemeProps) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const page = PAGES.find(({ to }) => pathname.startsWith(to));
  const title = page ? t.nav[page.key] : "Quotify";

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <title>{`${title} | Quotify`}</title>

      <div className="sticky bottom-0 z-10 order-last border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:top-0 lg:order-first lg:flex lg:h-dvh lg:w-56 lg:shrink-0 lg:flex-col lg:border-e lg:border-t-0 lg:bg-surface-3 lg:p-3">
        <div className="hidden px-3 pt-2 pb-6 lg:block">
          <Logo />
        </div>
        <Nav />
        <div className="mt-auto hidden lg:block">
          <Settings {...themeProps} />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip px-4 lg:px-8">
        <header className="flex min-h-16 items-center justify-between gap-3 lg:min-h-20">
          <h1 className="text-2xl font-semibold lg:text-[1.75rem]">{title}</h1>
          <button
            type="button"
            popoverTarget="settings"
            aria-label={t.settings.title}
            className="-me-2 grid size-11 place-items-center rounded-lg text-ink-2 lg:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6 fill-none stroke-current stroke-[1.8]"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
              <circle cx="16" cy="8" r="2.5" />
              <circle cx="8" cy="16" r="2.5" />
            </svg>
          </button>
          <div
            id="settings"
            popover="auto"
            className="inset-auto end-3 top-15 w-64 rounded-xl border border-line bg-surface p-2 text-ink shadow-soft lg:hidden"
          >
            <Settings {...themeProps} />
          </div>
        </header>
        <main className="flex flex-1 flex-col pb-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
