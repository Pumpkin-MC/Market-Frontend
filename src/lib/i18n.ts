import i18n, { type BackendModule } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { loadTranslationCatalog } from './translationCatalog';
import LanguageDetector from 'i18next-browser-languagedetector';

const SUPPORTED_LANGUAGES = [
  'en',
  'de',
  'fr',
  'es',
  'ru',
  'zh',
  'pt',
  'pl',
  'tr',
  'ja',
  'ko',
  'it',
  'nl',
] as const;

type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const localeLoaders: Record<SupportedLanguage, () => Promise<{ default: Record<string, unknown> }>> = {
  en: () => import('./englishCatalog'),
  de: () => import('../locales/de.json'),
  fr: () => import('../locales/fr.json'),
  es: () => import('../locales/es.json'),
  ru: () => import('../locales/ru.json'),
  zh: () => import('../locales/zh.json'),
  pt: () => import('../locales/pt.json'),
  pl: () => import('../locales/pl.json'),
  tr: () => import('../locales/tr.json'),
  ja: () => import('../locales/ja.json'),
  ko: () => import('../locales/ko.json'),
  it: () => import('../locales/it.json'),
  nl: () => import('../locales/nl.json'),
};

const ui = import.meta.glob<Record<string, unknown>>(
  ['../locales/ui/*.json', '!../locales/ui/en.json'],
  { import: 'default' },
);
const legal = import.meta.glob<Record<string, unknown>>('../locales/legal/*.json', { import: 'default' });

async function loadLocale(language: string, namespace: string, loader: typeof localeLoaders.en) {
  if (namespace === 'legal') {
    return legal[`../locales/legal/${language}.json`]?.() ?? {};
  }
  return loadTranslationCatalog(language, loader, ui[`../locales/ui/${language}.json`]);
}

const lazyLocaleBackend: BackendModule = {
  type: 'backend',
  init() {
    // No runtime configuration required
  },
  read(language, _namespace, callback) {
    const baseLang = language.split('-')[0].toLowerCase() as SupportedLanguage;
    const loader = localeLoaders[baseLang] ?? localeLoaders.en;
    loadLocale(baseLang, _namespace, loader)
      .then(data => callback(null, data))
      .catch((err) => callback(err as Error, null));
  },
};

export const i18nReady = i18n
  .use(lazyLocaleBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false,
    },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: 'i18nextLng',
      caches: ['localStorage'],
    },
  });

export default i18n;
