import { expect, test } from 'bun:test';
import { listingLocaleKey, withDefaultDescription } from '../src/features/studio/manage/listingLocales.ts';

test('listing defaults reuse the stored spelling and preserve other regions', () => {
  const existing = { en_us: '', 'en-GB': 'British', 'fr-CA': 'Québec' };
  expect(withDefaultDescription(existing)).toEqual(existing);
  expect(listingLocaleKey(existing, 'en-US')).toBe('en_us');
  expect(withDefaultDescription({ en_GB: 'British' })).toEqual({ en_GB: 'British', 'en-US': 'British' });
});

test('command editing keeps original keys, preferring exact matches and preserving scripts', () => {
  const descriptions = { zh_tw: '範例', 'sr-Latn': 'Primer', 'fr-CA': 'Québec' };
  descriptions[listingLocaleKey(descriptions, 'zh-TW')] = '範例二';
  expect(descriptions).toEqual({ zh_tw: '範例二', 'sr-Latn': 'Primer', 'fr-CA': 'Québec' });
  expect(listingLocaleKey(descriptions, 'SR_LATN')).toBe('sr-Latn');
  expect(listingLocaleKey(descriptions, 'sr-Cyrl')).toBe('sr-Cyrl');
  expect(listingLocaleKey({ ...descriptions, 'zh-TW': '例子' }, 'zh-TW')).toBe('zh-TW');
});
