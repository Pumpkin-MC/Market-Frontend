import { getLocalizedText } from './languages';

// Plugin and command descriptions can be plain text, JSON, or a locale map.
export function pluginDescription(raw: unknown, language: string): string {
  if (!raw) return '';
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return typeof raw === 'string' ? raw : '';

  const descriptions: Record<string, string> = {};
  for (const [locale, entry] of Object.entries(value)) {
    const text = typeof entry === 'string' ? entry : entry?.description || entry?.shortDescription;
    if (typeof text === 'string' && text.trim()) descriptions[locale] = text;
  }
  return getLocalizedText(descriptions, language);
}
