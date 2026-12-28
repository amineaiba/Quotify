import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { LanguageSelect } from "../../components/LanguageSelect";
import { useToast } from "../../components/Toast";
import { useAuth } from "../../lib/AuthContext";
import type { Me } from "../../lib/business";
import { DICTIONARIES, useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";
import type { Theme } from "../../lib/useTheme";
import { Knob } from "./Knob";
import { SaveState } from "./SaveState";
import { useSaveMe } from "./useSaveMe";

export type ThemeProps = { theme: Theme; onToggleTheme: () => void };

type GeneralSettingsProps = {
  me: Me;
  canLeave: () => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
} & ThemeProps;

export function GeneralSettings({
  me,
  canLeave,
  onDirtyChange,
  theme,
  onToggleTheme,
}: GeneralSettingsProps) {
  const { t } = useI18n();
  const { logout } = useAuth();
  const toast = useToast();
  const save = useSaveMe();
  const [name, setName] = useState(me.name);
  const dirty = name.trim() !== me.name;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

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
        <SaveState error={save.error} />
        <Button
          type="submit"
          variant="primary"
          className="w-fit"
          disabled={!name.trim() || name.trim() === me.name}
          pending={save.isPending && t.settings.saving}
        >
          {t.catalog.save}
        </Button>
      </form>
      <div className="flex flex-col border-t border-line pt-2 *:-mx-3">
        <LanguageSelect onChange={(lang) => toast({ text: DICTIONARIES[lang].settings.saved })} />
        <button
          type="button"
          role="switch"
          aria-checked={theme === "dark"}
          onClick={() => {
            onToggleTheme();
            toast({ text: t.settings.saved });
          }}
          className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-[15px] text-ink-2 hover:bg-surface-2/60"
        >
          {t.settings.darkTheme}
          <Knob on={theme === "dark"} />
        </button>
      </div>
      <Button className="w-fit" onClick={async () => {
          if (!(await canLeave())) return;
          logout();
          toast({ text: t.auth.signedOut });
        }}
      >
        {t.settings.logout}
      </Button>
    </section>
  );
}
