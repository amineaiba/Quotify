import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";
import { useI18n, type Lang } from "../../lib/i18n/I18nContext";
import { useLandingText } from "../../lib/i18n/landing";
import type { Theme } from "../../lib/useTheme";

export type ThemeProps = { theme: Theme; onToggleTheme: () => void };

export function LandingHeader({ theme, onToggleTheme }: ThemeProps) {
  const { t, lang, setLang } = useI18n();
  const text = useLandingText();
  const themeLabel = theme === "dark" ? t.settings.lightTheme : t.settings.darkTheme;

  return (
    <header className="mx-auto flex w-full max-w-6xl items-center gap-1 px-4 py-3 sm:gap-3 lg:px-8">
      <Logo />
      <select
        aria-label={t.settings.language}
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        className="ms-auto min-h-11 rounded-lg bg-transparent px-1 font-medium *:bg-surface"
      >
        <option value="fr">Fr</option>
        <option value="ar">ع</option>
        <option value="en">En</option>
      </select>
      <button
        type="button"
        aria-label={themeLabel}
        title={themeLabel}
        onClick={onToggleTheme}
        className="grid size-11 place-items-center rounded-lg hover:bg-surface-2"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </svg>
      </button>
      <Link
        to="/login"
        className="flex min-h-11 items-center rounded-lg text-[15px] font-semibold whitespace-nowrap text-accent hover:text-accent-deep"
      >
        {text.signIn}
      </Link>
    </header>
  );
}
