import { LinkButton } from "../../components/Button";
import { Slip } from "../../components/Slip";
import { useLandingText } from "../../lib/i18n/landing";
import { Bubble } from "./Bubble";
import { appliedTier, EXAMPLES, priceLine, type BusinessId } from "./examples";

type HeroProps = { business: BusinessId; onBusinessChange: (business: BusinessId) => void };

export function Hero({ business, onBusinessChange }: HeroProps) {
  const text = useLandingText();
  const example = EXAMPLES[business];
  const { message, main, extra } = text.business[business];

  return (
    <section className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-7 px-4 pt-5 pb-20 lg:grid-cols-[minmax(0,1fr)_27rem] lg:grid-rows-[auto_1fr] lg:px-8 lg:pt-12 lg:pb-28">
      <div>
        <h1 className="text-[clamp(1.75rem,7.6vw,2.25rem)] leading-tight font-semibold text-balance lg:text-5xl lg:leading-[1.15]">
          {text.heroTitle}
        </h1>
        <p className="mt-4 max-w-lg text-lg leading-relaxed text-ink-2">{text.heroBody}</p>
      </div>

      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div
          role="group"
          aria-label={text.chooseBusiness}
          className="flex justify-between border-b border-line-strong"
        >
          {(Object.keys(EXAMPLES) as BusinessId[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === business}
              onClick={() => onBusinessChange(id)}
              className="-mb-px min-h-11 border-b-3 border-transparent text-[15px] text-ink-2 hover:text-ink aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-accent"
            >
              {text.business[id].name}
            </button>
          ))}
        </div>

        <div key={business} className="landing-demo pt-5">
          <p className="pb-2 text-sm text-ink-2">{text.fromClient}</p>
          <div className="min-h-24">
            <Bubble>{message}</Bubble>
          </div>
          <div className="pt-5">
            <Slip
              status="auto_sent"
              lines={[
                priceLine(main, example.quantity, appliedTier(example).price),
                priceLine(extra, example.extra.quantity, example.extra.price),
              ]}
            />
          </div>
        </div>
      </div>

      <LinkButton to="/login" variant="primary" className="lg:justify-self-start lg:self-start">
        {text.tryIt}
      </LinkButton>
    </section>
  );
}
