import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { AGENT_MODES, type Me } from "../../lib/business";
import { useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";
import { Knob } from "./Knob";
import { SaveState } from "./SaveState";
import { useSaveMe } from "./useSaveMe";

const MAX_AUTO_TOTAL = 2_147_483_647;

export function AgentSettings({
  me,
  onDirtyChange,
}: {
  me: Me;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useI18n();
  const save = useSaveMe();
  const saveLimit = useSaveMe();
  const savedText = me.max_auto_quote_total === null ? "" : String(me.max_auto_quote_total);
  const [maxTotal, setMaxTotal] = useState(savedText);
  // While saving, show the choice just made; on failure it falls back to the saved one.
  const shown = { ...me, ...(save.isPending ? save.variables : undefined) };

  const trimmed = maxTotal.trim();
  const parsed = trimmed === "" ? null : Number(trimmed);
  const limitChanged =
    shown.agent_mode === "balanced" &&
    (Number.isNaN(parsed) || parsed !== me.max_auto_quote_total);
  const limitValid =
    parsed === null || (Number.isInteger(parsed) && parsed > 0 && parsed <= MAX_AUTO_TOTAL);

  useEffect(() => {
    onDirtyChange(limitChanged);
  }, [limitChanged, onDirtyChange]);

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-surface p-5">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-xl font-semibold">{t.settings.agent}</h2>
        <SaveState {...save} />
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={shown.agent_enabled}
        aria-disabled={save.isPending}
        onClick={() => !save.isPending && save.mutate({ agent_enabled: !me.agent_enabled })}
        className="-mx-3 flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-1 text-start hover:bg-surface-2/60"
      >
        <span>
          <span className="block font-medium">{t.settings.agentSwitch}</span>
          <span className="block text-[15px] text-ink-2">
            {shown.agent_enabled ? t.settings.agentOn : t.settings.agentOff}
          </span>
        </span>
        <Knob on={shown.agent_enabled} />
      </button>
      <fieldset className="flex flex-col gap-2 border-t border-line pt-4">
        <legend className="float-start mb-2 w-full font-medium">{t.settings.modeTitle}</legend>
        {AGENT_MODES.map((mode) => (
          <label
            key={mode}
            className="flex cursor-pointer gap-3 rounded-lg border-2 border-line p-3 hover:border-line-strong has-checked:border-accent has-checked:bg-accent/8"
          >
            <input
              type="radio"
              name="agent_mode"
              checked={shown.agent_mode === mode}
              onChange={() => !save.isPending && save.mutate({ agent_mode: mode })}
              className="mt-1 size-4 shrink-0 accent-accent"
            />
            <span>
              <span className="block font-medium">{t.settings.mode[mode].name}</span>
              <span className="block text-[15px] leading-relaxed text-ink-2">
                {t.settings.mode[mode].text}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {shown.agent_mode === "balanced" && (
        <form
          className="flex flex-col gap-2 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (limitChanged && limitValid) saveLimit.mutate({ max_auto_quote_total: parsed });
          }}
        >
          <label className="flex flex-col gap-1.5 font-medium">
            {t.settings.maxAutoTotal}
            <input
              type="number"
              min={1}
              max={MAX_AUTO_TOTAL}
              step={1}
              inputMode="numeric"
              aria-describedby="max-auto-total-hint"
              value={maxTotal}
              onChange={(e) => {
                setMaxTotal(e.target.value);
                saveLimit.reset();
              }}
              className={inputClass}
            />
            <span id="max-auto-total-hint" className="text-sm font-normal text-ink-2">
              {t.settings.maxAutoTotalHint}
            </span>
          </label>
          <SaveState error={saveLimit.error} />
          <Button
            type="submit"
            variant="primary"
            className="w-fit"
            disabled={!limitChanged}
            pending={saveLimit.isPending && t.settings.saving}
          >
            {t.catalog.save}
          </Button>
        </form>
      )}
    </section>
  );
}
