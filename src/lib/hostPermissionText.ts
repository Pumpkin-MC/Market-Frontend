import type { TFunction } from 'i18next';
import type en from '../locales/en_us.json';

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
