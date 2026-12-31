import { expect, test } from 'bun:test';
import { createInstance } from 'i18next';
import { formErrorText } from '../src/features/account/formError.ts';
import { validateAndSanitizeImage, validateWasmFile } from '../src/lib/fileValidation.ts';
import { regionName } from '../src/lib/regions.ts';
import { playerBreakdownLabel, pluginLanguageLabel } from '../src/features/servers/format.ts';
import { formatAudienceCount, readAudienceRows } from '../src/features/studio/useAnalytics.ts';
import { createPluginMatcher } from '../src/lib/pluginListSearch.ts';
import en from '../src/locales/ui/en_us.json';
import zh from '../src/locales/ui/zh_cn.json';

test('linked server telemetry translates backend labels without renaming client brands', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'zh-CN', resources: { 'zh-CN': { translation: zh } } });
  const names = new Intl.DisplayNames('zh-CN', { type: 'language', fallback: 'none' });
  const label = (key, value) => playerBreakdownLabel(key, value, names, i18n.t);
  expect(label('locales', 'Chinese Traditional')).toBe(names.of('zh-Hant'));
  expect(label('locales', 'English (UK)')).toBe(names.of('en-GB'));
  expect(label('locales', 'af_za')).toBe(names.of('af-ZA'));
  expect(label('locales', 'zh')).toBe('中文');
  expect(label('locales', 'qaa')).toBe(zh.studioUi.unknown);
  expect(label('locales', 'qaa_US')).toBe(zh.studioUi.unknown);
  expect(label('locales', 'Esperanto')).toBe('Esperanto');
  expect(label('locales', 'unrecognized locale')).toBe('unrecognized locale');
  expect(label('viewDistances', '12 chunks')).toBe('12 个区块');
  expect(label('clientBrands', '12 chunks')).toBe('12 chunks');
  expect(pluginLanguageLabel('Wasm (Unknown)', i18n.t)).toBe(zh.serversUi.unknownWasm);
  expect(pluginLanguageLabel('MoonBit', i18n.t)).toBe('MoonBit');
});

test('form errors follow language changes without exposing English API messages', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: en },
      'zh-CN': { translation: zh },
    },
  });
  const local = { key: 'accountUi.invalid_email' };
  const server = { key: 'accountUi.registration_failed', detail: 'Username or email already exists' };
  expect(formErrorText(local, i18n.t)).toBe(en.accountUi.invalid_email);
  expect(formErrorText(server, i18n.t)).toBe(en.accountUi.registration_taken);
  await i18n.changeLanguage('zh-CN');
  expect(formErrorText(local, i18n.t)).toBe(zh.accountUi.invalid_email);
  expect(formErrorText(server, i18n.t)).toBe(zh.accountUi.registration_taken);
  expect(formErrorText({ ...server, detail: 'Rejected by server' }, i18n.t)).toBe(zh.accountUi.registration_failed);
  expect(formErrorText({ ...server, detail: {} }, i18n.t)).toBe(zh.accountUi.registration_failed);
});

test('existing upload errors follow the language without revalidating files', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en-US', resources: { 'en-US': { translation: en }, 'zh-CN': { translation: zh } } });
  const image = await validateAndSanitizeImage(new File(['invalid'], 'avatar.png'));
  const wasm = await validateWasmFile(new File(['invalid!'], 'plugin.wasm'));
  expect(image.error(i18n.t)).toContain('avatar.png');
  expect(wasm.error(i18n.t)).toBe(en.validationUi.header);
  await i18n.changeLanguage('zh-CN');
  expect(image.error(i18n.t)).toBe(zh.validationUi.image_type.replace('{{name}}', 'avatar.png'));
  expect(wasm.error(i18n.t)).toBe(zh.validationUi.header);
});

test('server and audience regions localize English names and unknown telemetry', () => {
  expect(regionName({ country: 'DE', countryName: 'Germany' }, 'de-DE')).toBe('Deutschland');
  const unknown = regionName({ country: 'Unknown' }, 'ja-JP');
  expect(unknown).toMatch(/[ぁ-んァ-ヶ一-龠]/);
  expect(regionName({ countryName: 'Global / Unknown' }, 'ja-JP')).toBe(unknown);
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
