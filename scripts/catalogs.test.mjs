import { expect, spyOn, test } from 'bun:test';
import { readLegalSections } from '../src/features/legal/sections.ts';
import { loadTranslationCatalog } from '../src/lib/translationCatalog.ts';
import englishLegal from '../src/locales/legal/en_us.json';

const base = async () => ({ default: { nav: { market: 'Market' } } });

test('English UI fallback is available without a separate chunk', async () => {
  const messages = await loadTranslationCatalog('en_us', () => import('../src/lib/englishCatalog.ts'));
  expect(messages.nav.market).toBe('Market');
  expect(messages.sharedUi.document_unavailable).toBeTruthy();
});

test('a missing or failed UI chunk preserves the base translations', async () => {
  const broken = async () => { throw new Error('UI chunk unavailable'); };
  const expected = (await base()).default;
  expect(await loadTranslationCatalog('de_de', base)).toEqual(expected);
  const warning = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    expect(await loadTranslationCatalog('de_de', base, broken)).toEqual(expected);
    expect(warning).toHaveBeenCalledTimes(1);
  } finally {
    warning.mockRestore();
  }
  const extra = async () => ({ sharedUi: { main: 'Hauptmenü' } });
  expect(await loadTranslationCatalog('de_de', base, extra)).toEqual({ ...expected, ...await extra() });
});

test('legal pages reject missing, empty and malformed sections without rendering a partial document', () => {
  const section = { title: 'Title', content: 'First line\nSecond line' };
  for (const value of ['privacy.sections', null, [], {}, { a: null }, { a: section, b: { title: 'Missing' } }]) {
    expect(readLegalSections(value)).toBeNull();
  }
  expect(readLegalSections({ a: section })).toEqual([{ id: 'a', ...section }]);
  for (const document of Object.values(englishLegal)) {
    expect(readLegalSections(document.sections)?.length).toBe(Object.keys(document.sections).length);
  }
});
