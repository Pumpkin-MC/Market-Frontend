import { normalizeLocaleKey } from '../../../lib/languages';

export const DEFAULT_LOCALE = 'en-US';
export type DescriptionDrafts = Record<string, { text: string; original?: unknown }>;

// Listings can contain arbitrary regions and scripts. Match spelling variants
// without changing the author's original keys or merging distinct translations.
export function listingLocaleKey(values: Record<string, unknown>, locale: string) {
  if (Object.hasOwn(values, locale)) return locale;
  const target = normalizeLocaleKey(locale);
  return Object.keys(values).find(key => normalizeLocaleKey(key) === target) ?? locale;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function descriptionText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return '';
  if (typeof value.description === 'string' && value.description) return value.description;
  return typeof value.shortDescription === 'string' ? value.shortDescription : '';
}

export function descriptionDrafts(raw: unknown): DescriptionDrafts {
  let values = raw;
  if (typeof raw === 'string') {
    try { values = JSON.parse(raw); } catch { /* plain text */ }
    if (!isRecord(values)) values = { [DEFAULT_LOCALE]: typeof values === 'string' ? values : raw };
  }
  if (!isRecord(values)) return {};
  return Object.fromEntries(Object.entries(values).map(([code, original]) =>
    [code, { text: descriptionText(original), original }]));
}

export function withDefaultDescription(values: DescriptionDrafts): DescriptionDrafts {
  if (Object.hasOwn(values, listingLocaleKey(values, DEFAULT_LOCALE))) return values;
  const fallback = values[listingLocaleKey(values, 'en-GB')] ?? values[listingLocaleKey(values, 'en')];
  return { ...values, [DEFAULT_LOCALE]: { text: fallback?.text ?? '' } };
}

// Only serialize current tabs. Keep untouched legacy objects intact, even when
// the editor showed their shortDescription in place of an empty description.
export function serializeDescriptions(values: DescriptionDrafts) {
  return Object.fromEntries(Object.entries(values).map(([code, { text, original }]) => {
    if (original !== undefined && text === descriptionText(original)) return [code, original];
    return [code, isRecord(original) ? { ...original, description: text } : text];
  }));
}
