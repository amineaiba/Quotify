import type { ReactNode } from "react";
import type { ImportItem, ImportPreview } from "../../lib/catalog";
import { formatNumber } from "../../lib/format";
import { useI18n } from "../../lib/i18n/I18nContext";

const headingClass = "text-sm font-semibold text-ink-2";
const listClass = "divide-y divide-line border-y border-line";

/** What an import would do: counts, then changes, new items and bad lines. */
export function ImportPreviewList({ preview }: { preview: ImportPreview }) {
  const { t } = useI18n();
  const text = t.catalog.csv;
  const counts = [
    [preview.new.length, text.new(preview.new.length)],
    [preview.changed.length, text.changed(preview.changed.length)],
    [preview.unchanged, text.unchanged(preview.unchanged)],
  ] as const;

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex gap-2">
        {counts.map(([count, label], index) => (
          <li key={index} className="flex-1 border-s-2 border-line ps-3">
            <span className="block text-2xl font-semibold tabular-nums">{formatNumber(count)}</span>
            <span className="text-sm text-ink-3">{label}</span>
          </li>
        ))}
      </ul>

      {preview.changed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className={headingClass}>{text.changedTitle}</h3>
          <ul className={listClass}>
            {preview.changed.map((item) => (
              <Item key={item.name} item={item} before={item.before} />
            ))}
          </ul>
        </section>
      )}

      {preview.new.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className={headingClass}>{text.newTitle}</h3>
          <ul className={listClass}>
            {preview.new.map((item) => (
              <Item key={item.name} item={item} />
            ))}
          </ul>
        </section>
      )}

      {preview.errors.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className={`${headingClass} text-alert`}>{text.badTitle}</h3>
          <ul className={listClass}>
            {preview.errors.map(({ line, code }) => (
              <li key={line} className="py-2 text-[15px]">
                <span className="font-semibold tabular-nums">{text.line(line)}</span>
                {" · "}
                {text.row[code as keyof typeof text.row]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One item with a line for each price. A changed one also shows what it was. */
function Item({ item, before }: { item: ImportItem; before?: ImportItem }) {
  const { t, price } = useI18n();
  const text = t.catalog.csv;
  const was = new Map(before?.tiers.map((tier) => [tier.min_qty, tier.unit_price]));
  const now = new Map(item.tiers.map((tier) => [tier.min_qty, tier.unit_price]));
  const quantities = [...new Set([...was.keys(), ...now.keys()])].sort((a, b) => a - b);

  return (
    <li className="py-2.5">
      <p className="font-semibold wrap-anywhere">
        {before && before.name !== item.name && (
          <Old value={<bdi>{before.name}</bdi>} />
        )}
        <bdi>{item.name}</bdi>
      </p>
      <p className="text-sm text-ink-3">
        {before && before.unit !== item.unit && <Old value={<bdi>{before.unit}</bdi>} />}
        {t.catalog.perUnit(`\u2068${item.unit}\u2069`)}
      </p>
      <dl className="mt-1">
        {quantities.map((quantity) => {
          const old = was.get(quantity);
          const next = now.get(quantity);
          return (
            <div key={quantity} className="flex flex-wrap justify-between gap-x-3 text-[15px]">
              <dt className="text-ink-3">
                {t.catalog.fromQty(`\u2068${formatNumber(quantity)} ${item.unit}\u2069`)}
              </dt>
              <dd className="ms-auto tabular-nums">
                {old !== undefined && old !== next && <Old value={price(old)} />}
                {next === undefined ? (
                  <span className="text-ink-3">{text.removedPrice}</span>
                ) : (
                  <span className={old === next ? "text-ink-2" : "font-semibold"}>{price(next)}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </li>
  );
}

/** A value that is replaced: struck through, then an arrow toward the new one. */
function Old({ value }: { value: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <span className="sr-only">{t.catalog.csv.was} </span>
      <s className="font-normal text-ink-3">{value}</s>
      <span aria-hidden="true" className="mx-1.5 inline-block font-normal text-ink-3 rtl:-scale-x-100">
        →
      </span>
    </>
  );
}
