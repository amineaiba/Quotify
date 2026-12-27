import { useEffect, useState } from "react";
import { useI18n } from "../../lib/i18n/I18nContext";
import { Logo } from "../Logo";
import { Icon } from "./Icon";
import { Nav, TOOLTIP } from "./Nav";

const STORAGE_KEY = "quotify-sidebar";

/** The bottom bar on phones; on large screens a column that collapses to icons. */
export function Sidebar() {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(STORAGE_KEY) === "collapsed");
  const label = collapsed ? t.nav.expand : t.nav.collapse;

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, collapsed ? "collapsed" : "open");
  }, [collapsed]);

  return (
    <div
      data-bar="nav"
      className={`sticky bottom-0 z-10 order-last border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:top-0 lg:order-first lg:flex lg:h-dvh lg:shrink-0 lg:flex-col lg:border-e lg:border-t-0 lg:bg-surface-3 lg:p-3 lg:transition-[width] lg:duration-200 motion-reduce:transition-none ${collapsed ? "lg:w-[4.5rem]" : "lg:w-56"}`}
    >
      <div
        className={`hidden pt-2 pb-6 lg:flex lg:items-center lg:gap-1 ${collapsed ? "flex-col" : "justify-between ps-3"}`}
      >
        <Logo compact={collapsed} />
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
          className="group relative grid size-11 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2"
        >
          <Icon
            path="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16"
            className="rtl:-scale-x-100"
          />
          <span className={`whitespace-nowrap text-[15px] ${TOOLTIP}`}>{label}</span>
        </button>
      </div>
      <Nav collapsed={collapsed} />
    </div>
  );
}
