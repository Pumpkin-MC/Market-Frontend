import { expect, test } from 'bun:test';
import { createInstance } from 'i18next';
import { permissionScanLabel, reportPermissionScan, staffPermissionScan } from '../src/lib/wasmPermissions.ts';
import en from '../src/locales/en_us.json';
import zh from '../src/locales/zh_cn.json';

const component = { has_binary: true, is_component: true };
const inspect = wasm_capabilities => staffPermissionScan({ has_binary: true, wasm_capabilities });

test('only a successful scan with an explicit empty list reports zero host permissions', () => {
  const report = {
    ...component,
    metadata_status: 'extracted',
    runtime_permissions: [],
    command_permissions: ['trace.inspect'],
    declared_permissions: ['trace.inspect'],
  };
  const empty = { status: 'extracted', permissions: [] };
  expect(reportPermissionScan(report)).toEqual(empty);
  expect(inspect({ is_component: true, metadata_extracted: true, metadata_scan_version: 3, permissions: [] })).toEqual(empty);
  for (const runtime_permissions of [null, undefined, '']) {
    expect(reportPermissionScan({ ...report, runtime_permissions }).status).toBe('unavailable');
  }
  expect(reportPermissionScan({ ...report, metadata_extracted: false }).status).toBe('unavailable');
  expect(reportPermissionScan({ ...report, is_component: false }).status).toBe('unavailable');
  expect(inspect({ metadata_extracted: true }).status).toBe('unavailable');
});

test('staff only reports zero for scans that verified the empty list', () => {
  const raw = { is_component: true, metadata_extracted: true };
  for (const metadata_scan_version of [undefined, 0, 1, 2]) {
    const scan = { ...raw, metadata_scan_version };
    expect(inspect({ ...scan, permissions: [] })).toEqual({ status: 'unavailable', permissions: null });
    expect(inspect({ ...scan, permissions: ['http.outbound'] }).permissions).toEqual(['http.outbound']);
  }
  expect(inspect({ ...raw, metadata_scan_version: 4, permissions: [] }).permissions).toEqual([]);
});

test('failed and unavailable scans ignore stale permissions and remain distinct in both views', () => {
  for (const status of ['failed', 'unavailable']) {
    const expected = { status, permissions: null };
    for (const runtime_permissions of [null, [], [{ id: 'server.shutdown' }]]) {
      expect(reportPermissionScan({ ...component, metadata_status: status, runtime_permissions })).toEqual(expected);
    }
    expect(inspect({
      is_component: true,
      metadata_extracted: false,
      metadata_scan_failed: status === 'failed',
      permissions: [],
    })).toEqual(expected);
  }
  expect(reportPermissionScan(null).status).toBe('unavailable');
  expect(inspect(null).status).toBe('unavailable');
});

test('pending uploads and core modules do not report empty component permissions', () => {
  const core = { has_binary: true, is_component: false, metadata_extracted: false };
  const report = { ...core, metadata_status: 'not_applicable', network_access: true, runtime_permissions: [] };
  expect(reportPermissionScan(report)).toEqual({ status: 'not_applicable', permissions: null });
  expect(inspect({ ...core, permissions: [] }).status).toBe('not_applicable');
  expect(reportPermissionScan({ ...report, has_binary: false }).status).toBe('pending');
  expect(staffPermissionScan({ has_binary: false, wasm_capabilities: core }).status).toBe('pending');
});

test('reports without a status require positive extraction evidence before using the permission list', () => {
  const permissions = [{ id: 'fs.read.data' }, { id: 'server.shutdown' }];
  const report = { ...component, runtime_permissions: permissions };
  expect(reportPermissionScan({ ...report, metadata_extracted: true }).permissions).toEqual(permissions);
  expect(reportPermissionScan({ ...report, metadata_extracted: false }).permissions).toBeNull();
  expect(reportPermissionScan({ ...component, runtime_permissions: [] }).status).toBe('unavailable');
  expect(reportPermissionScan({ ...report, metadata_status: 'unknown' }).permissions).toBeNull();
});

test('switching languages preserves distinct scan labels and the actual host permission count', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en-US',
    resources: { 'en-US': { translation: en }, 'zh-CN': { translation: zh } },
  });
  const empty = inspect({ metadata_extracted: true, metadata_scan_version: 3, permissions: [] });
  const two = inspect({ metadata_extracted: true, permissions: ['fs.read.data', 'fs.write.data'] });
  for (const [language, messages] of [['en-US', en], ['zh-CN', zh]]) {
    await i18n.changeLanguage(language);
    const labels = ['failed', 'unavailable', 'pending', 'not_applicable'].map(status => {
      const label = permissionScanLabel({ status, permissions: null }, i18n.t);
      expect(label).toBe(messages.plugin.permission_scan[status]);
      return label;
    });
    const zero = permissionScanLabel(empty, i18n.t);
    expect(zero).toContain('0');
    expect(permissionScanLabel(two, i18n.t)).toContain('2');
    expect(new Set([...labels, zero]).size).toBe(5);
  }
});
