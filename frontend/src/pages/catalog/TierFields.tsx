import { useRef } from "react";
import { useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";

export type TierRow = { min_qty: string; unit_price: string };

export function TierFields({ tiers, onChange }: { tiers: TierRow[]; onChange: (tiers: TierRow[]) => void }) {
  const { t } = useI18n();
  const addButton = useRef<HTMLButtonElement>(null);
  const fields = [
    { field: "min_qty", label: t.catalog.minQty },
    { field: "unit_price", label: t.catalog.price },
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      {tiers.map((tier, index) => (
        <div key={index} className="flex items-end gap-2">
          {fields.map(({ field, label }) => (
            <label key={field} className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
              {label}
              <input
                required
                // A price just added: only the first one starts filled.
                autoFocus={index > 0 && field === "min_qty" && !tier.min_qty}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={tier[field]}
                onChange={(e) =>
                  onChange(
                    tiers.map((row, i) => (i === index ? { ...row, [field]: e.target.value } : row)),
                  )
                }
                className={inputClass}
              />
            </label>
          ))}
          {tiers.length > 1 && (
            <button
              type="button"
              aria-label={t.catalog.removeTier}
              onClick={() => {
                onChange(tiers.filter((_, i) => i !== index));
                addButton.current?.focus();
              }}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-xl text-ink-3 hover:bg-surface-2 hover:text-alert"
            >
              ×
            </button>
          )}
        </div>
      ))}
      <button
        ref={addButton}
        type="button"
        onClick={() => onChange([...tiers, { min_qty: "", unit_price: "" }])}
        className="min-h-11 w-fit font-medium text-accent hover:underline"
      >
        {t.catalog.addTier}
      </button>
    </div>
  );
}
