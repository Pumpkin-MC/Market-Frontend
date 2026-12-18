import { expect, test } from 'bun:test';
import {
  descriptionDrafts, listingLocaleKey, serializeDescriptions, withDefaultDescription,
} from '../src/features/studio/manage/listingLocales.ts';

test('listing defaults reuse the stored spelling and preserve other regions', () => {
  const defaults = raw => serializeDescriptions(withDefaultDescription(descriptionDrafts(raw)));
  const existing = { en_us: '', 'en-GB': 'British', 'fr-CA': 'Québec' };
  expect(defaults(existing)).toEqual(existing);
  expect(listingLocaleKey(existing, 'en-US')).toBe('en_us');
  expect(defaults({ en_GB: 'British' })).toEqual({ en_GB: 'British', 'en-US': 'British' });
});

test('command editing keeps original keys, preferring exact matches and preserving scripts', () => {
  const descriptions = { zh_tw: '範例', 'sr-Latn': 'Primer', 'fr-CA': 'Québec' };
  descriptions[listingLocaleKey(descriptions, 'zh-TW')] = '範例二';
  expect(descriptions).toEqual({ zh_tw: '範例二', 'sr-Latn': 'Primer', 'fr-CA': 'Québec' });
  expect(listingLocaleKey(descriptions, 'SR_LATN')).toBe('sr-Latn');
  expect(listingLocaleKey(descriptions, 'sr-Cyrl')).toBe('sr-Cyrl');
  expect(listingLocaleKey({ ...descriptions, 'zh-TW': '例子' }, 'zh-TW')).toBe('zh-TW');
});

test('untouched nested listing and command descriptions keep every original field', () => {
  const stored = {
    en_us: { name: 'Example', description: 'Full', shortDescription: 'Brief' },
    'zh-TW': { name: '範例', description: '', shortDescription: '短說明' },
    zh_cn: { shortDescription: '仅有短说明' },
    'fr-CA': 'Québec',
  };
  for (const raw of [stored, JSON.stringify(stored)]) {
    const drafts = withDefaultDescription(descriptionDrafts(raw));
    expect(drafts.en_us.text).toBe('Full');
    expect(drafts['zh-TW'].text).toBe('短說明');
    expect(drafts.zh_cn.text).toBe('仅有短说明');
    expect(serializeDescriptions(drafts)).toEqual(stored);
  }
});

test('editing the body preserves metadata without restoring deleted languages', () => {
  const original = { name: '範例', shortDescription: '短說明', extra: { v: 1 } };
  const drafts = descriptionDrafts({ zh_tw: original, de: { description: 'Entfernen' } });
  drafts[listingLocaleKey(drafts, 'zh-TW')].text = '完整說明';
  delete drafts.de;
  drafts['fr-CA'] = { text: 'Québec' };
  expect(serializeDescriptions(drafts)).toEqual({
    zh_tw: { ...original, description: '完整說明' },
    'fr-CA': 'Québec',
  });
  expect(serializeDescriptions(descriptionDrafts('Plain command'))).toEqual({ 'en-US': 'Plain command' });
});
