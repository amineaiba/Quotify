import type { ReactNode } from "react";

/** List beside its detail on large screens; on phones only one of the two shows. */
export function Split({ list, open, children }: { list: ReactNode; open: boolean; children: ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-8 xl:grid-cols-[24rem_minmax(0,1fr)]">
      <div
        className={`flex-col gap-3 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto ${open ? "hidden" : "flex"}`}
      >
        {list}
      </div>
      <div data-open={open} className={`min-w-0 lg:block ${open ? "" : "hidden"}`}>{children}</div>
    </div>
  );
}
