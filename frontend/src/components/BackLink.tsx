import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n/I18nContext";

/** Phone only: from a detail back to its list. */
export function BackLink({ to }: { to: string }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="-ms-1 flex min-h-11 w-fit items-center gap-1 pe-3 font-medium text-accent lg:hidden">
      <svg
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current stroke-2 rtl:-scale-x-100"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {t.common.back}
    </Link>
  );
}
