import { Slip } from "../../components/Slip";
import { useI18n } from "../../lib/i18n/I18nContext";

/** Large screens only: what Quotify makes, on its own paper. */
export function SampleQuote() {
  const { t } = useI18n();
  const { sample } = t.auth;
  const line = (name: string, unit: string, quantity: number, unit_price: number) => ({
    item_id: name,
    name,
    unit,
    quantity,
    unit_price,
    applied_min_qty: 1,
    total: quantity * unit_price,
  });

  return (
    <div className="hidden w-full max-w-sm flex-col gap-6 lg:flex">
      <p className="text-3xl leading-snug font-semibold text-balance">{t.auth.welcome}</p>
      <Slip
        status="auto_sent"
        lines={[line(sample.print, sample.unit, 6, 1500), line(sample.install, sample.job, 1, 2000)]}
      />
    </div>
  );
}
