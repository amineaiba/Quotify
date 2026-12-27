import { Button } from "../../components/Button";
import type { CatalogItem } from "../../lib/catalog";
import { formatNumber } from "../../lib/format";
import { useI18n } from "../../lib/i18n/I18nContext";

type CatalogRowProps = {
  item: CatalogItem;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

export function CatalogRow({ item, isDeleting, onEdit, onDelete }: CatalogRowProps) {
  const { t, price } = useI18n();
  const tiers = [...item.tiers].sort((a, b) => a.min_qty - b.min_qty);
  const flat = tiers.length === 1 && tiers[0].min_qty === 1;

  return (
    <li className="flex flex-col gap-3 p-4 md:grid md:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)_auto] md:items-center md:gap-6 md:px-5">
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
        <Button size="sm" className="flex-1 md:flex-none" onClick={onEdit}>
          {t.catalog.edit}
        </Button>
        <Button size="sm" className="flex-1 text-alert md:flex-none" disabled={isDeleting} onClick={onDelete}>
          {t.catalog.remove}
        </Button>
      </div>
    </li>
  );
}
