import i18n, { type BackendModule } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { loadTranslationCatalog } from './translationCatalog';
import LanguageDetector from 'i18next-browser-languagedetector';
import { DEFAULT_LANGUAGE, LANGUAGE_OPTIONS, languageTag, parseLanguage, resolveLanguage, type LanguageCode } from './languages';

const LANGUAGE_CACHE_KEY = 'i18nextLng';

const localeLoaders: Record<LanguageCode, () => Promise<{ default: Record<string, unknown> }>> = {
  en_us: () => import('./englishCatalog'),
  de_de: () => import('../locales/de_de.json'),
  fr_fr: () => import('../locales/fr_fr.json'),
  es_es: () => import('../locales/es_es.json'),
  it_it: () => import('../locales/it_it.json'),
  nl_nl: () => import('../locales/nl_nl.json'),
  pt_br: () => import('../locales/pt_br.json'),
  pl_pl: () => import('../locales/pl_pl.json'),
  ru_ru: () => import('../locales/ru_ru.json'),
  tr_tr: () => import('../locales/tr_tr.json'),
  ja_jp: () => import('../locales/ja_jp.json'),
  ko_kr: () => import('../locales/ko_kr.json'),
  zh_cn: () => import('../locales/zh_cn.json'),
  zh_tw: () => import('../locales/zh_tw.json'),
  zh_hk: () => import('../locales/zh_hk.json'),
};

const ui = import.meta.glob<Record<string, unknown>>(
  ['../locales/ui/*.json', '!../locales/ui/en_us.json'],
  { import: 'default' },
);
const legal = import.meta.glob<Record<string, unknown>>('../locales/legal/*.json', { import: 'default' });

async function loadLocale(language: LanguageCode, namespace: string) {
  if (namespace === 'legal') {
    return legal[`../locales/legal/${language}.json`]?.() ?? {};
  }
  return loadTranslationCatalog(language, localeLoaders[language], ui[`../locales/ui/${language}.json`]);
}

const lazyLocaleBackend: BackendModule = {
  type: 'backend',
  init() {
    // No runtime configuration required
  },
  read(language, namespace, callback) {
    loadLocale(resolveLanguage(language), namespace)
      .then(data => callback(null, data))
      .catch((err) => callback(err as Error, null));
  },
};

i18n.on('languageChanged', language => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
  try {
    const previous = localStorage.getItem(LANGUAGE_CACHE_KEY);
    // Detect a usable browser language without overwriting an unknown preference on startup.
    if (!i18n.isInitialized && previous && !parseLanguage(previous)) return;
    localStorage.setItem(LANGUAGE_CACHE_KEY, resolveLanguage(language));
  } catch {
    // Storage may be disabled.
  }
});

export const i18nReady = i18n
  .use(lazyLocaleBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: languageTag(DEFAULT_LANGUAGE),
    supportedLngs: LANGUAGE_OPTIONS.map(({ value }) => languageTag(value)),
    load: 'currentOnly',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false,
    },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: LANGUAGE_CACHE_KEY,
      caches: [], // Persist the account code in languageChanged instead of the browser tag.
      convertDetectedLanguage: value => {
        const code = parseLanguage(value);
        return code ? languageTag(code) : 'und';
      },
    },
  });

export default i18n;
