const languageNames = {
  en_us: 'English',
  de_de: 'Deutsch',
  fr_fr: 'Français',
  es_es: 'Español',
  it_it: 'Italiano',
  nl_nl: 'Nederlands',
  pt_br: 'Português',
  pl_pl: 'Polski',
  ru_ru: 'Русский',
  tr_tr: 'Türkçe',
  ja_jp: '日本語',
  ko_kr: '한국어',
  zh_cn: '简体中文',
  zh_tw: '繁體中文（台灣）',
  zh_hk: '繁體中文（香港）',
};

export type LanguageCode = keyof typeof languageNames;
export const DEFAULT_LANGUAGE: LanguageCode = 'en_us';
export const LANGUAGE_OPTIONS = (Object.keys(languageNames) as LanguageCode[])
  .map(value => ({ value, label: languageNames[value] }));

export function normalizeLocaleKey(code: string): string {
  return code.trim().toLowerCase().replaceAll('_', '-');
}

export function getLocaleName(names: Intl.DisplayNames, code: string) {
  try {
    return names.of(normalizeLocaleKey(code)) ?? code;
  } catch {
    return code;
  }
}

// The browser, Intl and HTTP headers use BCP 47 tags.
export function languageTag(code: LanguageCode): string {
  const [language, region] = code.split('_');
  return `${language}-${region.toUpperCase()}`;
}

const catalogCodes = new Map(LANGUAGE_OPTIONS.map(({ value }) => [normalizeLocaleKey(value), value]));

// Keep unknown preferences distinct from the English fallback.
export function parseLanguage(code?: string | null): LanguageCode | undefined {
  if (typeof code !== 'string' || !code) return;
  const key = normalizeLocaleKey(code);
  const exact = catalogCodes.get(key);
  if (exact) return exact;

  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(key);
  } catch {
    return;
  }
  const { language, script, region } = locale;
  if (language === 'zh') {
    if (script === 'Hans') return 'zh_cn';
    if (region === 'HK' || region === 'MO') return 'zh_hk';
    if (script === 'Hant' || region === 'TW') return 'zh_tw';
    return 'zh_cn';
  }
  return LANGUAGE_OPTIONS.find(({ value }) => value.startsWith(`${language}_`))?.value;
}

export function resolveLanguage(code?: string | null): LanguageCode {
  return parseLanguage(code) ?? DEFAULT_LANGUAGE;
}

// Some old account records contain country codes. Never apply these aliases
// to browser languages or author translations (e.g. "ar" is Arabic there).
const legacyCountries = new Map<string, LanguageCode>([
  ['at', 'de_de'], ['ch', 'de_de'], ['mx', 'es_es'], ['ar', 'es_es'], ['cl', 'es_es'],
  ['co', 'es_es'], ['pe', 'es_es'], ['by', 'ru_ru'], ['kz', 'ru_ru'], ['ua', 'ru_ru'],
  ['cn', 'zh_cn'], ['tw', 'zh_tw'], ['hk', 'zh_hk'], ['mo', 'zh_hk'], ['br', 'pt_br'],
  ['jp', 'ja_jp'], ['kr', 'ko_kr'], ['be', 'nl_nl'],
]);

export function parseAccountLanguage(code?: string | null): LanguageCode | undefined {
  if (typeof code !== 'string') return;
  return parseLanguage(code) ?? legacyCountries.get(code.trim().toLowerCase());
}

// Turnstile has a shared Traditional Chinese translation.
export function turnstileLanguage(language: string): string {
  const code = resolveLanguage(language);
  if (code === 'zh_cn') return 'zh-CN';
  if (code === 'zh_tw' || code === 'zh_hk') return 'zh-TW';
  return code.split('_')[0];
}

const regionalFallbacks: Partial<Record<LanguageCode, string[]>> = {
  en_us: ['en', 'en-gb'],
  zh_cn: ['zh-hans', 'zh-hans-cn', 'zh-sg', 'zh', 'zh-tw', 'zh-hk', 'zh-hant'],
  zh_tw: ['zh-hant-tw', 'zh-hant', 'zh-hk', 'zh-hant-hk', 'zh', 'zh-cn', 'zh-hans'],
  zh_hk: ['zh-hant-hk', 'zh-hant', 'zh-tw', 'zh-hant-tw', 'zh', 'zh-cn', 'zh-hans'],
};

// Listings can use more specific language tags than the UI supports.
export function getLocalizedText(values: Record<string, string>, language: string): string {
  const exact = values[language];
  if (typeof exact === 'string' && exact.trim()) return exact;
  const texts = new Map<string, string>();
  for (const [code, value] of Object.entries(values)) {
    if (typeof value === 'string' && value.trim()) texts.set(normalizeLocaleKey(code), value);
  }

  const requested = normalizeLocaleKey(language);
  const base = requested.split('-')[0];
  const locale = parseLanguage(language);
  const candidates = locale
    ? [requested, normalizeLocaleKey(locale), ...(regionalFallbacks[locale] ?? [base])]
    : [requested, base];
  for (const code of candidates) {
    const value = texts.get(code);
    if (value) return value;
  }
  // Regional and last-resort fallbacks must not depend on JSON property order.
  const codes = [...texts.keys()].sort();
  const related = codes.find(code => code.startsWith(`${base}-`));
  if (related) return texts.get(related)!;
  return texts.get('en-us') ?? texts.get('en') ?? texts.get('en-gb') ?? texts.get(codes[0]) ?? '';
}
