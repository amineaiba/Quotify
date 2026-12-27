import { Link } from "react-router-dom";
import { useI18n } from "../../lib/i18n/I18nContext";
import type { QuoteListItem } from "../../lib/quotes";
import { WaitingReply } from "./WaitingReply";

/** Home shows the newest few; the review page has them all. */
const SHOWN = 4;

export function Waiting({ replies }: { replies: QuoteListItem[] }) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-4">
      <div>
        <p className="text-ink-2">{t.home.greeting}</p>
        <h2 className="text-2xl leading-snug font-semibold text-balance">
          {replies.length ? t.home.held(replies.length) : t.home.nothingHeld}
        </h2>
      </div>
      {replies.length ? (
        <ul aria-label={t.review.queue} className="grid items-start gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {replies.slice(0, SHOWN).map((reply) => (
            <WaitingReply key={reply.id} reply={reply} />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-line-strong px-5 py-10 leading-relaxed text-ink-2">
          {t.review.emptyBody}
        </p>
      )}
      {replies.length > SHOWN && (
        <Link to="/review" className="flex min-h-11 w-fit items-center font-medium text-accent hover:underline">
          {t.home.allWaiting}
        </Link>
      )}
    </section>
  );
}
