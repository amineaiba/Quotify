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
      className={`sticky bottom-0 z-10 order-last border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:top-0 lg:order-first lg:flex lg:h-dvh lg:shrink-0 lg:flex-col lg:border-e lg:border-t-0 lg:bg-surface-3 lg:p-3 lg:transition-[width] lg:duration-200 motion-reduce:transition-none ${collapsed ? "lg:w-[4.5rem]" : "lg:w-56"}`}
    >
      <div className={`hidden pt-2 pb-6 lg:flex ${collapsed ? "justify-center" : "px-3"}`}>
        <Logo compact={collapsed} />
      </div>
      <Nav collapsed={collapsed} />
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
        className={`group relative mt-auto hidden min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] text-ink-3 hover:bg-surface-2 lg:flex ${collapsed ? "justify-center" : ""}`}
      >
        <Icon
          path="M15 6l-6 6 6 6"
          className={collapsed ? "-scale-x-100 rtl:scale-x-100" : "rtl:-scale-x-100"}
        />
        <span className={`whitespace-nowrap ${collapsed ? TOOLTIP : ""}`}>{label}</span>
      </button>
    </div>
  );
}
