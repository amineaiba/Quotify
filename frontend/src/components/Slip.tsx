import type { PriceLine } from "../lib/conversations";
import { formatNumber } from "../lib/format";
import { useI18n } from "../lib/i18n/I18nContext";
import type { QuoteStatus } from "../lib/quotes";
import { paperClass, quotePaper } from "../lib/styles";

type SlipProps = {
  lines: PriceLine[];
  status: QuoteStatus;
  date?: string;
  /** Line totals being edited; `null` is an empty field. */
  totals?: (number | null)[];
  /** Makes the line totals editable. */
  onTotalChange?: (index: number, total: number | null) => void;
  disabled?: boolean;
  /** Tears the page off the stub. */
  torn?: boolean;
};

/** A quote as a page of a paper quote book. */
export function Slip({ lines, status, date, totals, onTotalChange, disabled, torn }: SlipProps) {
  const { t, price, dateTime } = useI18n();
  const original = lines.reduce((sum, line) => sum + line.total, 0);
  const total = totals ? totals.reduce<number>((sum, value) => sum + (value ?? 0), 0) : original;

  return (
    <section aria-label={t.quote.title} className="slip">
      <div
        className={`slip-stub flex items-center justify-between gap-3 px-5 pt-3.5 pb-4 ${paperClass[quotePaper[status]]}`}
      >
        <span className="font-semibold">{t.quote.status[status]}</span>
        {date && <time dateTime={date} className="text-sm">{dateTime(date)}</time>}
      </div>

      <div className={`slip-page px-5 pt-5 pb-5 ${torn ? "torn" : ""}`}>
        <h3 className="text-xl font-semibold">{t.quote.title}</h3>
        <ul className="mt-1">
          {lines.map((line, index) => (
            <li
              key={index}
              className="flex min-h-16 items-center justify-between gap-4 border-b border-line py-2.5"
            >
              <div className="min-w-0">
                <div className="leading-snug wrap-anywhere">{line.name}</div>
                <div className="text-sm text-ink-3">
                  {t.quote.unitPrice(
                    `\u2068${formatNumber(line.quantity)} ${line.unit}\u2069`,
                    price(line.unit_price),
                  )}
                </div>
              </div>
              {onTotalChange ? (
                <TotalInput
                  label={t.quote.priceFor(line.name)}
                  value={totals ? totals[index] : line.total}
                  disabled={disabled}
                  onChange={(value) => onTotalChange(index, value)}
                />
              ) : (
                <span className="shrink-0 font-medium tabular-nums">{price(line.total)}</span>
              )}
            </li>
          ))}
        </ul>

        <div aria-hidden="true" className="slip-rules" />

        <div className="flex flex-wrap items-end justify-between gap-x-4 pt-4">
          <span className="pb-1 font-medium">{t.quote.total}</span>
          <div className="ms-auto text-end tabular-nums">
            {total !== original && (
              <s className="block text-ink-3" aria-label={`${t.quote.oldTotal} ${price(original)}`}>
                {price(original)}
              </s>
            )}
            <output className="block text-[clamp(1.75rem,8.5vw,2.25rem)] leading-tight font-semibold whitespace-nowrap">
              {price(total)}
            </output>
          </div>
        </div>
      </div>
    </section>
  );
}

function TotalInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number | null;
  disabled?: boolean;
  onChange: (value: number | null) => void;
}) {
  return (
    <input
      aria-label={label}
      aria-invalid={!value}
      dir="ltr"
      inputMode="numeric"
      maxLength={11}
      disabled={disabled}
      value={value === null ? "" : formatNumber(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        onChange(digits ? Number(digits) : null);
      }}
      className="h-11 w-28 shrink-0 rounded-t-md border-b-2 border-accent bg-accent/8 px-2.5 text-end text-lg font-semibold text-accent tabular-nums outline-none focus:bg-accent/16 aria-invalid:border-alert"
    />
  );
}
