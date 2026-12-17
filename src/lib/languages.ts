const languageNames = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  nl: 'Nederlands',
  pt: 'Português',
  pl: 'Polski',
  ru: 'Русский',
  tr: 'Türkçe',
  ja: '日本語',
  ko: '한국어',
  zh: '简体中文',
  'zh-TW': '繁體中文（台灣）',
  'zh-HK': '繁體中文（香港）',
};

export const LANGUAGE_OPTIONS = (Object.keys(languageNames) as (keyof typeof languageNames)[])
  .map(value => ({ value, label: languageNames[value] }));

// Keep "zh" as the existing Simplified Chinese account and localStorage value.
export function resolveLanguage(code?: string | null): string {
  const [base, ...parts] = (code || 'en').trim().toLowerCase().split(/[-_]/);
  if (base !== 'zh') return base;
  if (parts.includes('hans')) return 'zh';
  if (parts.includes('hk') || parts.includes('mo')) return 'zh-HK';
  if (parts.includes('tw') || parts.includes('hant')) return 'zh-TW';
  return 'zh';
}

// Turnstile has a shared Traditional Chinese translation.
export function turnstileLanguage(language: string): string {
  if (language === 'zh') return 'zh-CN';
  return language === 'zh-HK' ? 'zh-TW' : language;
}

const regionalFallbacks: Record<string, string[]> = {
  en: ['en-us', 'en-gb'],
  zh: ['zh-cn', 'zh-hans', 'zh-hans-cn', 'zh-sg', 'zh-tw', 'zh-hk', 'zh-hant'],
  'zh-TW': ['zh-hant-tw', 'zh-hant', 'zh-hk', 'zh-hant-hk', 'zh', 'zh-cn', 'zh-hans'],
  'zh-HK': ['zh-hant-hk', 'zh-hant', 'zh-tw', 'zh-hant-tw', 'zh', 'zh-cn', 'zh-hans'],
};

// Listings can use more specific language tags than the UI supports.
export function getLocalizedText(values: Record<string, string>, language: string): string {
  const normalize = (code: string) => code.toLowerCase().replaceAll('_', '-');
  const texts = new Map<string, string>();
  for (const [code, value] of Object.entries(values)) {
    if (typeof value === 'string' && value.trim()) texts.set(normalize(code), value);
  }

  const locale = resolveLanguage(language);
  const candidates = [normalize(language), normalize(locale), ...(regionalFallbacks[locale] ?? [])];
  for (const code of candidates) {
    const value = texts.get(code);
    if (value) return value;
  }
  // Regional and last-resort fallbacks must not depend on JSON property order.
  const codes = [...texts.keys()].sort();
  const base = locale.split('-')[0];
  const related = codes.find(code => code.startsWith(`${base}-`));
  if (related) return texts.get(related)!;
  return texts.get('en-us') ?? texts.get('en') ?? texts.get('en-gb') ?? texts.get(codes[0]) ?? '';
}
