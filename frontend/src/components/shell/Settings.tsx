import { useI18n, type Lang } from "../../lib/i18n/I18nContext";
import { useAuth } from "../../lib/AuthContext";
import type { Theme } from "../../lib/useTheme";

const LANGUAGES: { value: Lang; name: string }[] = [
  { value: "fr", name: "Français" },
  { value: "ar", name: "العربية" },
  { value: "en", name: "English" },
];

const ITEM = "min-h-11 w-full rounded-lg px-3 text-start text-[15px] text-ink-2 hover:bg-surface-2";

export type ThemeProps = { theme: Theme; onToggleTheme: () => void };

export function Settings({ theme, onToggleTheme }: ThemeProps) {
  const { lang, setLang, t } = useI18n();
  const { logout } = useAuth();

  return (
    <div className="flex flex-col">
      <label className="flex min-h-11 items-center gap-2 rounded-lg ps-3 text-[15px] text-ink-2">
        {t.settings.language}
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className="ms-auto min-h-11 rounded-lg bg-transparent px-2 font-medium text-ink"
        >
          {LANGUAGES.map(({ value, name }) => (
            <option key={value} value={value} lang={value} className="bg-surface">
              {name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className={ITEM} onClick={onToggleTheme}>
        {theme === "dark" ? t.settings.lightTheme : t.settings.darkTheme}
      </button>
      <button type="button" className={ITEM} onClick={logout}>
        {t.settings.logout}
      </button>
    </div>
  );
}
