import { expect, test } from 'bun:test';
import { createInstance } from 'i18next';
import { LANGUAGE_OPTIONS, languageTag } from '../src/lib/languages.ts';
import { hostPermissionText, staffPermissionLabel, wasmCapabilityLabel } from '../src/lib/hostPermissionText.ts';
import en from '../src/locales/en_us.json';
import zh from '../src/locales/zh_cn.json';
import zhUi from '../src/locales/ui/zh_cn.json';

test('staff labels translate known Wasm capabilities and retain exact permission IDs', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'zh-CN', resources: { 'zh-CN': { translation: { ...zh, ...zhUi } } } });
  expect(wasmCapabilityLabel('scheduler', i18n.t)).toBe(zhUi.staffUi.scheduler);
  expect(wasmCapabilityLabel('constructor', i18n.t)).toBe('constructor');
  const dns = staffPermissionLabel('network.dns', i18n.t);
  expect(dns).toContain(zh.plugin.host_permissions.network_dns.label);
  expect(dns).toContain('network.dns');
  expect(staffPermissionLabel('sys.env.Java.Home', i18n.t)).toContain('sys.env.Java.Home');
  expect(staffPermissionLabel('fs.custom', i18n.t).split('fs.custom')).toHaveLength(2);
});

test('risk labels and inspection hints switch languages without the UI chunk', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en-US', fallbackLng: 'en-US', resources: { 'en-US': { translation: en } } });
  for (const { value } of LANGUAGE_OPTIONS) {
    const tag = languageTag(value);
    const catalog = await Bun.file(new URL(`../src/locales/${value}.json`, import.meta.url)).json();
    i18n.addResourceBundle(tag, 'translation', catalog);
    await i18n.changeLanguage(tag);

    const risks = ['low', 'medium', 'high'].map(level => i18n.t(`storeUi.risk_${level}`));
    expect(new Set(risks).size).toBe(3);
    if (value !== 'en_us') {
      for (const risk of risks) expect(['LOW', 'MEDIUM', 'HIGH']).not.toContain(risk);
    }
    for (const key of ['storeUi.block_permissions', 'storeUi.inspect_capabilities', 'staff.rescan_failed']) {
      expect(i18n.t(key, { returnDetails: true }).usedLng).toBe(tag);
    }
    expect(i18n.t('storeUi.block_permissions')).toContain('<setting/>');
    expect(i18n.t('storeUi.commands', { count: 1 })).toContain('1');
    expect(i18n.t('storeUi.commands', { count: 2 })).toContain('2');
  }
});

test('permission details follow the selected language and keep distinct socket operations', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en-US',
    resources: { 'en-US': { translation: en }, 'zh-CN': { translation: zh } },
  });
  const tcp = () => hostPermissionText('network.tcp.connect', i18n.t);
  expect(tcp()).toEqual(en.plugin.host_permissions.network_tcp_connect);
  await i18n.changeLanguage('zh-CN');
  expect(tcp()).toEqual(zh.plugin.host_permissions.network_tcp_connect);
  expect(hostPermissionText('network.tcp.bind', i18n.t)).toEqual(zh.plugin.host_permissions.network_tcp_bind);
  expect(hostPermissionText('fs.write.data', i18n.t).description).toContain('plugins/data/<name>/');
  expect(hostPermissionText('server.shutdown', i18n.t)).toEqual(zh.plugin.host_permissions.server_shutdown);
});

test('permission parameters preserve case and punctuation without selecting translation keys', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en-US', resources: { 'en-US': { translation: en } } });
  const variable = hostPermissionText('sys.env.Java.Home', i18n.t);
  expect(variable.label).toContain('Java.Home');
  expect(variable.description).toContain('Java.Home');
  expect(hostPermissionText('sys.env', i18n.t)).toEqual(en.plugin.host_permissions.sys_env);

  for (const [id, group] of [
    ['network.extension', 'other_network'], ['http.extension', 'other_network'],
    ['fs.extension', 'other_filesystem'], ['network_tcp', 'custom'], ['constructor', 'custom'],
  ]) {
    const text = hostPermissionText(id, i18n.t);
    expect(text.label).toContain(id);
    expect(text.description).toBe(en.plugin.host_permissions[group].description);
  }
});
