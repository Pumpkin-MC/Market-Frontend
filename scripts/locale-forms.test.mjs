import { expect, test } from 'bun:test';
import { createInstance } from 'i18next';
import { formErrorText } from '../src/features/account/formError.ts';
import { formatAudienceCount, readAudienceRows } from '../src/features/studio/useAnalytics.ts';
import { createPluginMatcher } from '../src/lib/pluginListSearch.ts';

test('an existing form error follows the active language and preserves server messages', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: { accountUi: { invalid_email: 'Invalid email' } } },
      'zh-CN': { translation: { accountUi: { invalid_email: '邮箱无效' } } },
    },
  });
  const local = { key: 'accountUi.invalid_email' };
  const server = { ...local, detail: 'Rejected by server' };
  expect(formErrorText(local, i18n.t)).toBe('Invalid email');
  expect(formErrorText(server, i18n.t)).toBe(server.detail);
  await i18n.changeLanguage('zh-CN');
  expect(formErrorText(local, i18n.t)).toBe('邮箱无效');
  expect(formErrorText(server, i18n.t)).toBe(server.detail);
  expect(formErrorText({ ...local, detail: {} }, i18n.t)).toBe('邮箱无效');
});

test('Turkish plugin search matches English identifiers and localized names and categories', () => {
  const categoryLabel = key => key === 'Utilities' ? 'İşlevler' : key;
  const matches = query => createPluginMatcher(query, 'tr-TR', categoryLabel);
  const plugin = { id: 123, category: 'Utilities' };
  for (const field of ['name', 'public_id', 'dev_name']) {
    expect(matches(' api ')({ ...plugin, [field]: 'Pumpkin API' })).toBe(true);
  }
  expect(matches('inci')({ ...plugin, name: 'İNCİ' })).toBe(true);
  expect(matches('UTILITIES')(plugin)).toBe(true);
  expect(matches('işlevler')(plugin)).toBe(true);
  expect(matches('123')(plugin)).toBe(true);
  expect(matches(' ')(plugin)).toBe(true);
  expect(matches('unknown')(plugin)).toBe(false);
});

test('audience rows preserve zero and localized counts while missing fields render a placeholder', () => {
  const [row] = readAudienceRows([{ country: 'DE', servers: 0, players: 1234, visitors: null }]);
  expect(formatAudienceCount(row.servers, 'de-DE')).toBe('0');
  expect(formatAudienceCount(row.players, 'de-DE')).toBe('1.234');
  expect(formatAudienceCount(row.visitors, 'de-DE')).toBe('—');
  expect(formatAudienceCount(row.freeDownloads, 'de-DE')).toBe('—');
  expect(readAudienceRows(undefined)).toEqual([]);
  expect(readAudienceRows([null, { country: 1 }])).toEqual([]);
});
