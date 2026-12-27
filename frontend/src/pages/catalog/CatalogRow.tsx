import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Button } from "../../components/Button";
import { useConfirm } from "../../components/Confirm";
import { useToast } from "../../components/Toast";
import { CATALOG_KEY, catalogApi, type CatalogItem } from "../../lib/catalog";
import { formatNumber } from "../../lib/format";
import { useI18n } from "../../lib/i18n/I18nContext";

type CatalogRowProps = {
  item: CatalogItem;
  /** Set when this item was just added or changed; a new object marks it again. */
  mark: CatalogItem | null;
  onEdit: () => void;
  /** Deleted by mistake: creates it again. */
  onUndo: (item: CatalogItem) => Promise<void>;
};

export function CatalogRow({ item, mark, onEdit, onUndo }: CatalogRowProps) {
  const { t, price, errorText } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const row = useRef<HTMLLIElement>(null);
  const tiers = [...item.tiers].sort((a, b) => a.min_qty - b.min_qty);
  const flat = tiers.length === 1 && tiers[0].min_qty === 1;

  useEffect(() => {
    if (!mark || !row.current) return;
    row.current.scrollIntoView({ block: "nearest" });
    row.current.animate([{ backgroundColor: "var(--copy-blue)" }, { backgroundColor: "transparent" }], {
      duration: 1800,
      easing: "ease-in",
    });
    if (document.activeElement === document.body) {
      row.current.querySelector("button")?.focus({ preventScroll: true });
    }
  }, [mark]);

  const remove = useMutation({
    mutationFn: () => catalogApi.remove(item.id),
    onSuccess: () => {
      const el = row.current;
      if (el?.contains(document.activeElement)) {
        const near = (el.nextElementSibling ?? el.previousElementSibling)?.querySelector("button");
        (near ?? document.getElementById("add-item"))?.focus({ preventScroll: true });
      }
      queryClient.setQueryData<CatalogItem[]>(CATALOG_KEY, (items) => items?.filter(({ id }) => id !== item.id));
      queryClient.invalidateQueries({ queryKey: CATALOG_KEY });
      toast({
        text: t.catalog.removed(item.name),
        action: { label: t.common.undo, onClick: () => onUndo(item) },
      });
    },
  });

  async function askRemove() {
    if (await confirm({ title: t.catalog.confirmRemove(item.name), yes: t.catalog.remove })) remove.mutate();
  }

  return (
    <li
      ref={row}
      className="flex scroll-mt-4 scroll-mb-40 flex-col gap-3 p-4 first:rounded-t-xl last:rounded-b-xl md:grid md:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)_auto] md:items-center md:gap-6 md:px-5"
    >
      <div>
        <h2 className="font-semibold wrap-anywhere">
          <bdi>{item.name}</bdi>
        </h2>
        <p className="text-sm text-ink-3">{t.catalog.perUnit(`\u2068${item.unit}\u2069`)}</p>
      </div>
      {/* The price ladder: one step for each starting quantity. */}
      <dl className="flex flex-wrap gap-y-2">
        {tiers.map((tier) => (
          <div key={tier.id} className="min-w-28 flex-1 border-s-2 border-line ps-3 pe-2 md:max-w-44">
            <dt className={`text-[13px] text-ink-3 ${flat ? "sr-only" : ""}`}>
              {t.catalog.fromQty(`\u2068${formatNumber(tier.min_qty)} ${item.unit}\u2069`)}
            </dt>
            <dd className="text-lg font-semibold tabular-nums">{price(tier.unit_price)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1 md:flex-none" disabled={remove.isPending} onClick={onEdit}>
          {t.catalog.edit}
        </Button>
        <Button
          size="sm"
          className="flex-1 text-alert md:flex-none"
          pending={remove.isPending && t.catalog.removing}
          onClick={askRemove}
        >
          {t.catalog.remove}
        </Button>
      </div>
      <p role="alert" className="text-sm font-medium text-alert empty:hidden md:col-span-full md:text-end">
        {remove.error && errorText(remove.error)}
      </p>
    </li>
  );
}
