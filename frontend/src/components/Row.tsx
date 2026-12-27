import type { ReactNode, Ref } from "react";
import { Link } from "react-router-dom";

type RowProps = {
  to: string;
  name: string;
  date?: string;
  text?: string | null;
  tag?: ReactNode;
  amount?: string | null;
  current?: boolean;
  /** Marks a row that waits for the owner with the yellow copy. */
  waiting?: boolean;
};

export function RowList({ label, children, ref }: { label: string; children: ReactNode; ref?: Ref<HTMLUListElement> }) {
  return (
    <ul ref={ref} aria-label={label} className="divide-y divide-line overflow-hidden rounded-xl bg-surface">
      {children}
    </ul>
  );
}

export function Row({ to, name, date, text, tag, amount, current, waiting }: RowProps) {
  return (
    <li>
      <Link
        to={to}
        aria-current={current || undefined}
        className={`flex flex-col gap-1 px-4 py-3 -outline-offset-2 hover:bg-surface-2/50 aria-[current]:bg-accent/10 ${waiting ? "border-s-4 border-copy-yellow" : ""}`}
      >
        <span className="flex items-baseline justify-between gap-3">
          <bdi className="truncate font-medium">{name}</bdi>
          {date && <span className="shrink-0 text-[13px] text-ink-3">{date}</span>}
        </span>
        {text && (
          <span dir="auto" className="truncate text-[15px] text-ink-2">
            {text}
          </span>
        )}
        {(tag || amount) && (
          <span className="flex min-h-6 items-center justify-between gap-3">
            <span>{tag}</span>
            <span className="font-semibold tabular-nums">{amount}</span>
          </span>
        )}
      </Link>
    </li>
  );
}
