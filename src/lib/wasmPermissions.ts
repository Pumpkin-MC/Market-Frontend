import type { TFunction } from 'i18next';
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

// Match Market-Backend's VERIFIED_PERMISSIONS_VERSION for raw staff inspections.
const VERIFIED_PERMISSIONS_VERSION = 3;

interface StaffPlugin {
  has_binary: boolean;
  wasm_capabilities?: (ScanMetadata & {
    metadata_scan_version?: number;
    permissions?: string[] | null;
  }) | null;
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
  const permissions = inspection?.permissions;
  const verified = (inspection?.metadata_scan_version ?? 0) >= VERIFIED_PERMISSIONS_VERSION;
  return resolveScan(plugin.has_binary, inspection, permissions?.length === 0 && !verified ? null : permissions);
}

export function permissionScanLabel(scan: PermissionScan<unknown>, t: TFunction) {
  return scan.status === 'extracted'
    ? t('plugin.permission_scan.count', { count: scan.permissions.length })
    : t(`plugin.permission_scan.${scan.status}`);
}
