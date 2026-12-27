/** Same number format as the server check in `services/quotes.py`. */
const NUMBER = /(?<!\d)(?:\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?!\d)|\d+)/g;
const CURRENCY = /^\s?(?:DA|DZD|دج|د\.ج|dinars?|دينار)/i;
/** Sizes, decimals and codes are not amounts: 3x1, 120 m², 2.5, A4. */
const NOT_AMOUNT_BEFORE = /[a-z×*]$|[x×*]\s$|\d[.,]$/i;
const NOT_AMOUNT_AFTER = /^(?:[.,]\d|[a-z]|\s?(?:[x×*%]|(?:mm|cm|km|kg|m|g|l|م|سم)(?![\p{L}'’])))/iu;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function findAmounts(message: string) {
  return [...message.matchAll(NUMBER)].flatMap((match) => {
    const text = match[0];
    const rest = message.slice(match.index + text.length);
    const hasCurrency = CURRENCY.test(rest);
    if (NOT_AMOUNT_BEFORE.test(message.slice(0, match.index))) return [];
    if (!hasCurrency && NOT_AMOUNT_AFTER.test(rest)) return [];
    return {
      index: match.index,
      text,
      value: Number(text.replace(/\D/g, "")),
      hasCurrency,
      beforeWord: !hasCurrency && /^\s\p{L}/u.test(rest),
    };
  });
}

const TOTAL = /(?:total|المجموع)[\s:=*]*$/i;

/** The message has this total, and the last "total" it writes is not another number. */
export function hasTotal(message: string, total: number) {
  const amounts = findAmounts(message);
  const written = amounts.filter(
    (a) => (a.hasCurrency || !a.beforeWord) && TOTAL.test(message.slice(0, a.index)),
  );
  return (
    amounts.some((a) => a.value === total) && (written.at(-1)?.value ?? total) === total
  );
}

function format(value: number, like: string) {
  const separator = like.match(/\D/)?.[0] ?? (like.length > 3 ? "" : " ");
  return String(value).replace(/\B(?=(\d{3})+$)/g, separator);
}

/** Rewrites the old line totals and old total inside the message with the new ones. */
export function updateAmounts(message: string, before: number[], after: number[]) {
  const changes = new Map<number, number[]>();
  [...before, sum(before)].forEach((old, i) => {
    changes.set(old, [...(changes.get(old) ?? []), after[i] ?? sum(after)]);
  });

  const amounts = findAmounts(message);
  // "2000 flyers : 2 000 DA": a number before a word is a quantity if the same number has a currency.
  const replaceable = amounts.filter(
    (a) => !a.beforeWord || !amounts.some((b) => b.value === a.value && b.hasCurrency),
  );
  // Equal old amounts follow the message order, the total last, so walk back from the end.
  let result = message;
  for (const { index, text, value } of replaceable.reverse()) {
    const targets = changes.get(value);
    if (!targets) continue;
    const next = targets.length > 1 ? targets.pop()! : targets[0];
    if (next === value) continue;
    result = result.slice(0, index) + format(next, text) + result.slice(index + text.length);
  }
  return result;
}
