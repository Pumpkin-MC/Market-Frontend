import { expect, test } from 'bun:test';
import { getLocalizedText, LANGUAGE_OPTIONS, resolveLanguage } from '../src/lib/languages.ts';
import { pluginDescription } from '../src/lib/pluginDescription.ts';

test('Chinese language preferences round-trip without losing their region', () => {
  const codes = LANGUAGE_OPTIONS.map(option => option.value);
  for (const code of ['zh', 'zh-TW', 'zh-HK']) {
    expect(codes).toContain(code);
    expect(resolveLanguage(code)).toBe(code);
  }
});

test('all three Chinese locales ship shared, interface and legal translations', async () => {
  for (const code of ['zh', 'zh-TW', 'zh-HK']) {
    for (const folder of ['', 'ui/', 'legal/']) {
      const file = new URL(`../src/locales/${folder}${code}.json`, import.meta.url);
      const catalog = await Bun.file(file).json();
      expect(Object.keys(catalog).length).toBeGreaterThan(0);
    }
  }
});

test('browser, account and legacy language tags resolve to the right catalog', () => {
  for (const [tag, expected] of Object.entries({
    'zh-CN': 'zh', 'zh-SG': 'zh', 'zh-Hans': 'zh', 'zh-Hans-HK': 'zh',
    'zh-Hant': 'zh-TW', 'zh-Hant-TW': 'zh-TW', zh_tw: 'zh-TW',
    'zh-Hant-HK': 'zh-HK', 'zh-MO': 'zh-HK', ZH_hk: 'zh-HK',
    'pt-BR': 'pt', 'en-US': 'en',
  })) expect(resolveLanguage(tag)).toBe(expected);
});

test('listings and commands prefer the requested region, then related Chinese text', () => {
  const descriptions = { 'en-US': 'Example', 'zh-CN': '示例', 'zh-TW': '範例', 'zh-hk': '例子' };
  expect(getLocalizedText(descriptions, 'zh')).toBe('示例');
  expect(pluginDescription(JSON.stringify(descriptions), 'zh-HK')).toBe('例子');
  expect(pluginDescription({ 'zh-TW': { description: '範例' } }, 'zh-TW')).toBe('範例');
  expect(getLocalizedText({ ...descriptions, 'zh-hk': ' ' }, 'zh-HK')).toBe('範例');
  expect(getLocalizedText({ zh: '示例', 'zh-Hant': '範例' }, 'zh-HK')).toBe('範例');
  expect(getLocalizedText({ en: 'Example', zh: '示例' }, 'zh-TW')).toBe('示例');
  expect(getLocalizedText({ fr: 'Bonjour', 'en-US': 'Hello' }, 'zh')).toBe('Hello');
  expect(pluginDescription('Plain text', 'zh-TW')).toBe('Plain text');
  expect(getLocalizedText({}, 'zh')).toBe('');
});

test('English listings and commands prefer the default region regardless of key order', () => {
  const translations = { 'en-GB': 'British', 'en-US': 'American' };
  for (const entries of [translations, { 'en-US': 'American', 'en-GB': 'British' }]) {
    expect(pluginDescription(entries, 'en')).toBe('American');
    expect(pluginDescription(entries, 'en-GB')).toBe('British');
    expect(pluginDescription({ ...entries, en: 'Generic' }, 'en')).toBe('Generic');
    expect(pluginDescription(entries, 'zh-HK')).toBe('American');
  }
  const other = { 'fr-FR': 'France', 'fr-CA': 'Canada' };
  const reversed = { 'fr-CA': 'Canada', 'fr-FR': 'France' };
  expect(getLocalizedText(other, 'fr')).toBe(getLocalizedText(reversed, 'fr'));
  expect(getLocalizedText(other, 'zh')).toBe(getLocalizedText(reversed, 'zh'));
});
