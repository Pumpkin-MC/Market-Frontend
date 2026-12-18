import { normalizeLocaleKey } from '../../../lib/languages';

export const DEFAULT_LOCALE = 'en-US';

// Listings can contain arbitrary regions and scripts. Match spelling variants
// without changing the author's original keys or merging distinct translations.
export function listingLocaleKey(values: Record<string, string>, locale: string) {
  if (Object.hasOwn(values, locale)) return locale;
  const target = normalizeLocaleKey(locale);
  return Object.keys(values).find(key => normalizeLocaleKey(key) === target) ?? locale;
}

export function withDefaultDescription(values: Record<string, string>) {
  if (Object.hasOwn(values, listingLocaleKey(values, DEFAULT_LOCALE))) return values;
  const fallback = values[listingLocaleKey(values, 'en-GB')] ?? values[listingLocaleKey(values, 'en')] ?? '';
  return { ...values, [DEFAULT_LOCALE]: fallback };
}
