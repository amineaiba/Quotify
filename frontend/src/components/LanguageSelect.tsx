import { useI18n, type Lang } from "../lib/i18n/I18nContext";

const LANGUAGES: { value: Lang; name: string }[] = [
  { value: "fr", name: "Français" },
  { value: "ar", name: "العربية" },
  { value: "en", name: "English" },
];

export function LanguageSelect({ onChange }: { onChange?: (lang: Lang) => void }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="flex min-h-11 items-center gap-2 rounded-lg ps-3 text-[15px] text-ink-2">
      {t.settings.language}
      <select
        value={lang}
        onChange={(e) => {
          const next = e.target.value as Lang;
          setLang(next);
          onChange?.(next);
        }}
        className="ms-auto min-h-11 rounded-lg bg-transparent px-2 font-medium text-ink"
      >
        {LANGUAGES.map(({ value, name }) => (
          <option key={value} value={value} lang={value} className="bg-surface">
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
