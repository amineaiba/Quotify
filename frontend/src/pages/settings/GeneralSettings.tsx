import { useState } from "react";
import { Button } from "../../components/Button";
import { LanguageSelect } from "../../components/LanguageSelect";
import { useAuth } from "../../lib/AuthContext";
import type { Me } from "../../lib/business";
import { useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";
import type { Theme } from "../../lib/useTheme";
import { Knob } from "./Knob";
import { SaveState } from "./SaveState";
import { useSaveMe } from "./useSaveMe";

export type ThemeProps = { theme: Theme; onToggleTheme: () => void };

export function GeneralSettings({ me, theme, onToggleTheme }: { me: Me } & ThemeProps) {
  const { t } = useI18n();
  const { logout } = useAuth();
  const save = useSaveMe();
  const [name, setName] = useState(me.name);

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-surface p-5">
      <h2 className="text-xl font-semibold">{t.settings.general}</h2>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ name: name.trim() });
        }}
      >
        <label className="flex flex-col gap-1.5 font-medium">
          {t.auth.business}
          <input
            required
            dir="auto"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              save.reset();
            }}
            className={inputClass}
          />
        </label>
        <SaveState {...save} />
        <Button
          type="submit"
          variant="primary"
          className="w-fit"
          disabled={save.isPending || !name.trim() || name.trim() === me.name}
        >
          {t.catalog.save}
        </Button>
      </form>
      <div className="flex flex-col border-t border-line pt-2 *:-mx-3">
        <LanguageSelect />
        <button
          type="button"
          role="switch"
          aria-checked={theme === "dark"}
          onClick={onToggleTheme}
          className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-[15px] text-ink-2"
        >
          {t.settings.darkTheme}
          <Knob on={theme === "dark"} />
        </button>
      </div>
      <Button className="w-fit" onClick={logout}>
        {t.settings.logout}
      </Button>
    </section>
  );
}
