import type { TFunction } from 'i18next';
import type en from '../locales/en_us.json';
import type { WasmMetadataStatus, WasmSecurityReport } from '../types/plugin';

type PermissionScan<T> =
  | { status: 'extracted'; permissions: T[] }
  | { status: Exclude<WasmMetadataStatus, 'extracted'>; permissions: null };

interface ScanMetadata {
  metadata_status?: WasmMetadataStatus;
  metadata_extracted?: boolean;
  metadata_scan_failed?: boolean;
  is_component?: boolean;
}

interface StaffPlugin {
  has_binary: boolean;
  wasm_capabilities?: (ScanMetadata & { permissions?: string[] | null }) | null;
}

function resolveScan<T>(
  hasBinary: boolean | undefined,
  metadata: ScanMetadata | null | undefined,
  permissions: T[] | null | undefined,
): PermissionScan<T> {
  if (hasBinary === false) return { status: 'pending', permissions: null };

  // Staff inspections expose raw flags instead of the public report's metadata_status.
  let status = metadata?.metadata_status;
  if (status === undefined) {
    if (metadata?.is_component === false) status = 'not_applicable';
    else if (metadata?.metadata_scan_failed === true) status = 'failed';
    else if (metadata?.metadata_extracted === true) status = 'extracted';
  }

  switch (status) {
    case 'pending':
    case 'not_applicable':
    case 'failed':
      return { status, permissions: null };
    case 'extracted':
      if (metadata?.is_component !== false && metadata?.metadata_extracted !== false && Array.isArray(permissions)) {
        return { status, permissions };
      }
  }
  return { status: 'unavailable', permissions: null };
}

export function reportPermissionScan(report?: WasmSecurityReport | null) {
  return resolveScan(report?.has_binary, report, report?.runtime_permissions);
}

export function staffPermissionScan(plugin: StaffPlugin) {
  const inspection = plugin.wasm_capabilities;
  return resolveScan(plugin.has_binary, inspection, inspection?.permissions);
}

export function permissionScanLabel(scan: PermissionScan<unknown>, t: TFunction) {
  return scan.status === 'extracted'
    ? t('plugin.permission_scan.count', { count: scan.permissions.length })
    : t(`plugin.permission_scan.${scan.status}`);
}

type PermissionKey = keyof typeof en.plugin.host_permissions;

// Only exact IDs may select a specific permission. Plugin-defined IDs are display data.
const permissionKeys = new Map<string, PermissionKey>([
  ['network.dns', 'network_dns'],
  ['network.tcp', 'network_tcp'],
  ['network.tcp.connect', 'network_tcp_connect'],
  ['network.tcp.bind', 'network_tcp_bind'],
  ['network.udp', 'network_udp'],
  ['network.udp.connect', 'network_udp_connect'],
  ['network.udp.bind', 'network_udp_bind'],
  ['network.udp.outgoingdatagram', 'network_udp_outgoingdatagram'],
  ['network.loopback', 'network_loopback'],
  ['network.outbound', 'network_outbound'],
  ['http.outbound', 'http_outbound'],
  ['fs.read.data', 'fs_read_data'],
  ['fs.write.data', 'fs_write_data'],
  ['sys.env', 'sys_env'],
  ['sys.info', 'sys_info'],
  ['sys.info.cpu', 'sys_info_cpu'],
  ['sys.info.ram', 'sys_info_ram'],
  ['sys.info.os', 'sys_info_os'],
  ['server.shutdown', 'server_shutdown'],
]);

export function hostPermissionText(id: string, t: TFunction) {
  let key = permissionKeys.get(id);
  let name = '';
  if (!key) {
    if (id.startsWith('sys.env.')) {
      name = id.slice('sys.env.'.length);
      key = 'env_variable';
    } else if (id.startsWith('network.') || id.startsWith('http.')) {
      key = 'other_network';
    } else {
      key = id.startsWith('fs.') ? 'other_filesystem' : 'custom';
    }
  }
  return {
    label: t(`plugin.host_permissions.${key}.label`, { id, name }),
    description: t(`plugin.host_permissions.${key}.description`, { name }),
  };
}
