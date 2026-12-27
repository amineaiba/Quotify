import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import type { CatalogItem, CatalogItemInput } from "../../lib/catalog";
import { useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";
import { useUnsavedGuard } from "../../lib/useUnsavedGuard";
import { TierFields, type TierRow } from "./TierFields";

type DialogProps = {
  /** `null` creates a new item. */
  item: CatalogItem | null;
  isSaving: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSave: (input: CatalogItemInput) => void;
};

function toRows(item: CatalogItem | null): TierRow[] {
  if (!item?.tiers.length) return [{ min_qty: "1", unit_price: "" }];
  return [...item.tiers]
    .sort((a, b) => a.min_qty - b.min_qty)
    .map((tier) => ({ min_qty: String(tier.min_qty), unit_price: String(tier.unit_price) }));
}

/** A sheet from the bottom on phones, a centered dialog on larger screens. */
export function CatalogItemDialog({ item, isSaving, errorMessage, onCancel, onSave }: DialogProps) {
  const { t } = useI18n();
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [tiers, setTiers] = useState(() => toRows(item));
  const [sameQty, setSameQty] = useState(false);
  const values = JSON.stringify([name, unit, tiers]);
  const [savedValues] = useState(values);
  const canLeave = useUnsavedGuard(values !== savedValues);
  const dialog = useRef<HTMLDialogElement>(null);

  // Closing before the unmount gives the focus back to the button that opened it.
  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  function leave() {
    if (!isSaving && canLeave()) onCancel();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = tiers.map((row) => ({
      min_qty: Number(row.min_qty),
      unit_price: Number(row.unit_price),
    }));
    const duplicated = new Set(parsed.map((tier) => tier.min_qty)).size !== parsed.length;
    setSameQty(duplicated);
    if (!duplicated) onSave({ name, unit, tiers: parsed });
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClose={({ currentTarget: el }) => {
        // Only when the browser closed it by itself: a second Escape, or "back" on Android.
        if (el.open || !el.isConnected) return;
        el.showModal();
        leave();
      }}
      aria-labelledby="item-title"
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg rounded-t-2xl bg-surface text-ink shadow-soft backdrop:bg-black/50 sm:mb-auto sm:rounded-2xl"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-5 pb-0">
        <h2 id="item-title" className="text-xl font-semibold">
          {item ? t.catalog.editTitle : t.catalog.add}
        </h2>
        <label className="flex flex-col gap-1.5 font-medium">
          {t.catalog.name}
          <input
            required
            dir="auto"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.catalog.namePlaceholder}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5 font-medium">
          {t.catalog.unit}
          <input
            required
            dir="auto"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder={t.catalog.unitPlaceholder}
            className={inputClass}
          />
        </label>
        <TierFields tiers={tiers} onChange={setTiers} />
        <div className="sticky bottom-0 flex flex-col gap-2 bg-surface pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p role="alert" className="text-sm font-medium text-alert empty:hidden">
            {sameQty ? t.catalog.sameQty : errorMessage}
          </p>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" className="flex-1" pending={isSaving && t.settings.saving}>
              {t.catalog.save}
            </Button>
            <Button disabled={isSaving} onClick={leave}>{t.catalog.cancel}</Button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
