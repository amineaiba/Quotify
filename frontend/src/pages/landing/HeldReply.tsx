import { useState } from "react";
import { Slip } from "../../components/Slip";
import { useI18n } from "../../lib/i18n/I18nContext";
import { useLandingText } from "../../lib/i18n/landing";
import { Bubble } from "./Bubble";
import { priceLine } from "./examples";

export function HeldReply() {
  const { t, price } = useI18n();
  const text = useLandingText();
  const [totals, setTotals] = useState<(number | null)[]>([120000, 2000]);
  const lines = [priceLine(text.heldLunch, 150, 850), priceLine(text.heldDelivery, 1, 2000)];
  const [lunch, delivery] = totals.map((total) => total ?? 0);

  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-x-16 gap-y-8 px-4 py-20 lg:grid-cols-[27rem_minmax(0,1fr)] lg:px-8 lg:py-28">
      <div className="lg:col-start-2 lg:self-end">
        <h2 className="text-2xl leading-snug font-semibold text-balance lg:text-3xl">
          {text.heldTitle}
        </h2>
        <p className="mt-3 max-w-lg leading-relaxed text-ink-2 lg:text-lg">{text.heldBody}</p>
        <div className="mt-6">
          <Bubble>{text.heldMessage}</Bubble>
        </div>
      </div>

      <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <p className="pb-3 font-medium text-accent">{text.heldHint}</p>
        <Slip
          lines={lines}
          status="pending"
          totals={totals}
          onTotalChange={(index, value) =>
            setTotals(totals.map((old, i) => (i === index ? value : old)))
          }
        />
      </div>

      <div className="lg:col-start-2 lg:self-start">
        <p className="pb-2 text-sm text-ink-2">{t.review.reply}</p>
        <p className="w-fit rounded-2xl rounded-ee-sm border border-line-strong bg-surface px-4 py-3 leading-relaxed whitespace-pre-line tabular-nums">
          {text.heldReply(price(lunch), price(delivery), price(lunch + delivery))}
        </p>
      </div>
    </section>
  );
}
