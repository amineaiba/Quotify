import type { Lang } from "./i18n/I18nContext";

const LOCALES: Record<Lang, string> = { fr: "fr-FR", ar: "ar-DZ-u-nu-latn", en: "en-GB" };

/** 11000 -> "11 000", with non-breaking spaces. */
export function formatNumber(value: number) {
  return String(value).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
}

export function formatPrice(amount: number, lang: Lang) {
  const number = formatNumber(amount);
  // Isolates keep the digits left to right inside Arabic text.
  return lang === "ar" ? `\u2066${number}\u2069\u00a0دج` : `${number}\u00a0DA`;
}

export function formatDateTime(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(LOCALES[lang], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** Two-letter avatar initials from a name, or the first two digits of a phone number. */
export function initials(name: string | null, phoneNumber: string) {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("");
  }
  return phoneNumber.replace(/\D/g, "").slice(-2);
}
