import type { OrderStatus } from "./orders";
import type { QuoteStatus } from "./quotes";

/** Shared text-input look, used by every form field in the app. */
export const inputClass =
  "min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-base text-ink outline-none focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--accent)_22%,transparent)]";

/** A dialog: a sheet from the bottom on phones, centered on larger screens. */
export const sheetClass =
  "mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg rounded-t-2xl bg-surface text-ink shadow-soft backdrop:bg-black/50 sm:mb-auto sm:rounded-2xl";

/** Paper colors carry the status: yellow waits, blue is sent, pink is rejected. */
export type Paper = "yellow" | "blue" | "pink" | "plain";

export const paperClass: Record<Paper, string> = {
  yellow: "bg-copy-yellow text-on-copy",
  blue: "bg-copy-blue text-on-copy",
  pink: "bg-copy-pink text-on-copy",
  plain: "bg-surface-2 text-ink-2",
};

export const quotePaper: Record<QuoteStatus, Paper> = {
  pending: "yellow",
  approved: "blue",
  auto_sent: "blue",
  rejected: "pink",
};

export const orderPaper: Record<OrderStatus, Paper> = {
  confirmed: "yellow",
  done: "blue",
  cancelled: "pink",
};
