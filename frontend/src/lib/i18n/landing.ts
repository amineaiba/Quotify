import { useI18n, type Lang } from "./I18nContext";
import { landingAr } from "./landingAr";
import { landingEn } from "./landingEn";
import { landingFr, type LandingText } from "./landingFr";

const TEXTS: Record<Lang, LandingText> = { fr: landingFr, ar: landingAr, en: landingEn };

export const useLandingText = () => TEXTS[useI18n().lang];
