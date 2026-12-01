import { createInstance } from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import ar from "./ar.json";
import en from "./en.json";

export type Language = "ar" | "en";
export type Message = keyof typeof en;

const i18next = createInstance();
void i18next.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: "ar",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  initAsync: false,
});

export function useCopy() {
  const { t, i18n } = useTranslation();
  const language: Language = i18n.language === "en" ? "en" : "ar";
  return {
    t: (key: Message, values?: Record<string, string>) =>
      String(t(key, values ?? {})),
    language,
    rtl: language === "ar",
    number: (value: number) => formatNumber(value, language),
  };
}

export function formatNumber(value: number, language: Language) {
  return new Intl.NumberFormat(language === "ar" ? "ar-EG-u-nu-arab" : "en", {
    maximumFractionDigits: 1,
    useGrouping: false,
  }).format(value);
}

export default i18next;
