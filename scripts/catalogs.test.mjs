import { expect, spyOn, test } from 'bun:test';
import { createInstance } from 'i18next';
import { LANGUAGE_OPTIONS, languageTag } from '../src/lib/languages.ts';
import { readLegalSections } from '../src/features/legal/sections.ts';
import { loadTranslationCatalog } from '../src/lib/translationCatalog.ts';
import englishLegal from '../src/locales/legal/en_us.json';

const base = async () => ({ default: { nav: { market: 'Market' } } });

test('English UI fallback is available without a separate chunk', async () => {
  const messages = await loadTranslationCatalog('en_us', () => import('../src/lib/englishCatalog.ts'));
  expect(messages.nav.market).toBe('Market');
  expect(messages.sharedUi.document_unavailable).toBeTruthy();
});

test('all surfaces and legal documents stay localized after switching languages', async () => {
  const i18n = createInstance();
  const english = (await import('../src/lib/englishCatalog.ts')).default;
  await i18n.init({ lng: 'en-US', fallbackLng: 'en-US', resources: { 'en-US': { translation: english, legal: englishLegal } } });
  for (const { value } of LANGUAGE_OPTIONS) {
    if (value === 'en_us') continue;
    const tag = languageTag(value);
    const messages = await loadTranslationCatalog(
      value,
      () => import(`../src/locales/${value}.json`),
      () => Bun.file(new URL(`../src/locales/ui/${value}.json`, import.meta.url)).json(),
    );
    i18n.addResourceBundle(tag, 'translation', messages);
    const legal = await Bun.file(new URL(`../src/locales/legal/${value}.json`, import.meta.url)).json();
    i18n.addResourceBundle(tag, 'legal', legal);
    await i18n.changeLanguage(tag);
    for (const key of [
      'sharedUi.cookie_intro', 'validationUi.extension', 'storeUi.coupon_expired',
      'storeUi.no_description', 'staffUi.dashboard_failed', 'serversUi.bedrockAddress',
      'staff.notifications.title', 'staff.notifications.queued_notice',
      'accountUi.security_desc', 'studioUi.create_draft_failed', 'studio.crashes.empty_desc', 'serversUi.loadFailed',
    ]) {
      const options = { address: 'example.test', campaign: 'v1', count: 2 };
      const result = i18n.t(key, { ...options, returnDetails: true });
      expect(result.usedLng).toBe(tag);
      expect(result.res).not.toBe(i18n.t(key, { ...options, lng: 'en-US' }));
    }
    for (const [key, document] of Object.entries(englishLegal)) {
      const sections = readLegalSections(i18n.t(`${key}.sections`, { ns: 'legal', returnObjects: true }));
      expect(sections?.map(section => section.id)).toEqual(Object.keys(document.sections));
      for (const { id, content } of sections) {
        expect(content).not.toBe(document.sections[id].content);
      }
    }
  }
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
