import { expect, test } from 'bun:test';
import {
  getLocalizedText, LANGUAGE_OPTIONS, languageTag, parseAccountLanguage,
  parseLanguage, resolveLanguage, turnstileLanguage,
} from '../src/lib/languages.ts';
import { pluginDescription } from '../src/lib/pluginDescription.ts';

const preferences = {
  en: 'en_us', de: 'de_de', fr: 'fr_fr', es: 'es_es', it: 'it_it', nl: 'nl_nl',
  pt: 'pt_br', pl: 'pl_pl', ru: 'ru_ru', tr: 'tr_tr', ja: 'ja_jp', ko: 'ko_kr',
  zh: 'zh_cn', 'zh-TW': 'zh_tw', 'zh-HK': 'zh_hk',
};

test('every legacy preference maps to a full code and a valid browser tag', () => {
  expect(LANGUAGE_OPTIONS.map(option => option.value)).toEqual(Object.values(preferences));
  for (const [legacy, code] of Object.entries(preferences)) {
    const tag = languageTag(code);
    expect(parseAccountLanguage(legacy)).toBe(code);
    expect(parseLanguage(legacy)).toBe(code);
    expect(resolveLanguage(code)).toBe(code);
    expect(resolveLanguage(tag)).toBe(code);
    expect(resolveLanguage(` ${code.toUpperCase()} `)).toBe(code);
    expect(tag).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
    expect(Intl.getCanonicalLocales(tag)).toEqual([tag]);
  }
});

test('every language ships the marketplace UI and English and Chinese also ship legal catalogs', async () => {
  for (const code of Object.values(preferences)) {
    const folders = ['', 'ui/'];
    if (['en_us', 'zh_cn', 'zh_tw', 'zh_hk'].includes(code)) folders.push('legal/');
    for (const folder of folders) {
      const file = new URL(`../src/locales/${folder}${code}.json`, import.meta.url);
      const catalog = await Bun.file(file).json();
      expect(Object.keys(catalog).length).toBeGreaterThan(0);
    }
  }
});

test('browser regions and scripts resolve without interpreting extension subtags as regions', () => {
  for (const [tag, expected] of Object.entries({
    'zh-CN': 'zh_cn', 'zh-SG': 'zh_cn', 'zh-Hans': 'zh_cn', 'zh-Hans-HK': 'zh_cn',
    'zh-Hant': 'zh_tw', 'zh-Hant-TW': 'zh_tw', zh_tw: 'zh_tw', 'zh-TW-x-hk': 'zh_tw',
    'zh-Hant-HK': 'zh_hk', 'zh-MO': 'zh_hk', ZH_hk: 'zh_hk', 'zh-Hant-MO': 'zh_hk',
    'pt-BR': 'pt_br', 'pt-PT': 'pt_br', 'en-GB': 'en_us', 'fr-CA': 'fr_fr',
  })) expect(parseLanguage(tag)).toBe(expected);
});

test('only legacy account values can represent a country instead of a language', () => {
  for (const [country, code] of Object.entries({ CN: 'zh_cn', tw: 'zh_tw', HK: 'zh_hk', AR: 'es_es', JP: 'ja_jp' })) {
    expect(parseAccountLanguage(country)).toBe(code);
    expect(parseLanguage(country)).toBeUndefined();
  }
  for (const unknown of [null, undefined, 1, '', 'unknown', 'zh--TW', 'xx_YY', 'en-US,fr']) {
    expect(parseAccountLanguage(unknown)).toBeUndefined();
    expect(parseLanguage(unknown)).toBeUndefined();
    expect(resolveLanguage(unknown)).toBe('en_us');
  }
});

test('Turnstile keeps its supported language identifiers', () => {
  expect(turnstileLanguage('zh_cn')).toBe('zh-CN');
  expect(turnstileLanguage('zh-TW')).toBe('zh-TW');
  expect(turnstileLanguage('zh_hk')).toBe('zh-TW');
  expect(turnstileLanguage('pt-BR')).toBe('pt');
  expect(turnstileLanguage('de_de')).toBe('de');
});

test('listing text accepts old and new keys without collapsing author locales', () => {
  const entries = { zh_tw: '台灣', 'zh-HK': '香港', zh: '简体', en_us: 'English' };
  expect(pluginDescription(entries, 'zh-TW')).toBe('台灣');
  expect(pluginDescription(entries, 'zh_hk')).toBe('香港');
  expect(pluginDescription(entries, 'zh_cn')).toBe('简体');
  expect(pluginDescription(entries, 'it_it')).toBe('English');
  expect(pluginDescription({ fr: 'Bonjour', 'fr-CA': 'Salut' }, 'fr_fr')).toBe('Bonjour');
  expect(pluginDescription({ 'sr-Latn': 'Primer', en: 'Example' }, 'sr_Latn')).toBe('Primer');
  expect(pluginDescription({ 'zh-TW': 'A', zh_tw: 'B' }, 'zh-TW')).toBe('A');
  expect(pluginDescription({ 'zh-TW': 'A', zh_tw: 'B' }, 'zh_tw')).toBe('B');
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
