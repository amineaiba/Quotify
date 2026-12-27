import { LinkButton } from "../../components/Button";
import { useLandingText } from "../../lib/i18n/landing";

export function Closing() {
  const text = useLandingText();

  return (
    <section className="slip-page rounded-none bg-copy-blue text-on-copy">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-x-16 gap-y-7 px-4 py-16 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:py-20">
        <div>
          <h2 className="text-2xl leading-snug font-semibold text-balance lg:text-3xl">
            {text.closingTitle}
          </h2>
          <p className="mt-3 leading-relaxed lg:text-lg">{text.closingBody}</p>
        </div>
        <LinkButton to="/login" variant="primary">
          {text.tryIt}
        </LinkButton>
      </div>
    </section>
  );
}
