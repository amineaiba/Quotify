import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError } from "../api";
import { formatDateTime, formatPrice } from "../format";
import { ar } from "./ar";
import { en } from "./en";
import { fr, type Dictionary } from "./fr";

export const DICTIONARIES = { fr, ar, en };
export type Lang = keyof typeof DICTIONARIES;

const STORAGE_KEY = "quotify-lang";

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Dictionary;
  price: (amount: number) => string;
  dateTime: (iso: string) => string;
  errorText: (error: unknown) => string;
};

const I18nContext = createContext<I18n | null>(null);

function getInitialLang(): Lang {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "ar" || stored === "en" ? stored : "fr";
}

function errorText(error: unknown, { errors }: Dictionary) {
  if (!(error instanceof ApiError)) return errors.unknown;
  if (error.status === 0) return errors.network;
  if (error.detail in errors.message) return errors.message[error.detail as keyof typeof errors.message];
  if (error.detail === "LOGIN_BAD_CREDENTIALS") return errors.badCredentials;
  if (error.detail === "REGISTER_USER_ALREADY_EXISTS") return errors.emailTaken;
  if (error.status === 401) return errors.signedOut;
  if (error.status === 404) return errors.gone;
  if (error.status === 409) return errors.alreadyReviewed;
  if (error.detail === "message_total_mismatch") return errors.totalMismatch;
  return errors.unknown;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const t = DICTIONARIES[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem(STORAGE_KEY, lang);
  }, [lang]);

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        t,
        price: (amount) => formatPrice(amount, lang),
        dateTime: (iso) => formatDateTime(iso, lang),
        errorText: (error) => errorText(error, t),
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
