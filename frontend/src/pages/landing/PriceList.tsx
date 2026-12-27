import { formatNumber } from "../../lib/format";
import { useI18n } from "../../lib/i18n/I18nContext";
import { useLandingText } from "../../lib/i18n/landing";
import { appliedTier, EXAMPLES, type BusinessId } from "./examples";

export function PriceList({ business }: { business: BusinessId }) {
  const { price } = useI18n();
  const text = useLandingText();
  const example = EXAMPLES[business];
  const applied = appliedTier(example);

  return (
    <section className="bg-surface-3">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-x-16 gap-y-8 px-4 py-16 lg:grid-cols-[minmax(0,1fr)_27rem] lg:px-8 lg:py-20">
        <div>
          <h2 className="text-2xl leading-snug font-semibold text-balance lg:text-3xl">
            {text.pricesTitle}
          </h2>
          <p className="mt-3 max-w-lg leading-relaxed text-ink-2 lg:text-lg">{text.pricesBody}</p>
        </div>
        <div>
          <h3 className="border-b-2 border-ink pb-2.5 text-lg font-semibold">
            {text.business[business].main.name}
          </h3>
          <ul>
            {example.tiers.map((tier) => (
              <li
                key={tier.from}
                className={`flex min-h-14 items-center justify-between gap-4 border-b border-line py-2 ${
                  tier === applied ? "font-semibold text-accent" : ""
                }`}
              >
                <div>
                  {text.fromQuantity(formatNumber(tier.from))}
                  {tier === applied && (
                    <div className="text-sm font-normal">
                      {text.applied(formatNumber(example.quantity))}
                    </div>
                  )}
                </div>
                <span className="text-lg tabular-nums">{price(tier.price)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
