import { matchPath } from 'react-router-dom';
import type { Plugin } from '../../types/plugin';

type SearchField = 'q' | 'sort' | 'category' | 'api_version' | 'type' | 'min_price' | 'max_price';
export type PluginSearchChanges = Partial<Record<SearchField, string>>;

export function pluginSearchParams({ pathname, search }: Pick<Location, 'pathname' | 'search'>) {
  return matchPath('/search', pathname) ? new URLSearchParams(search) : null;
}

export function updatePluginSearch(current: URLSearchParams, changes: PluginSearchChanges) {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

export function priceInCents(value: string) {
  const price = Number(value);
  if (!value.trim() || price < 0) return undefined;
  const cents = Math.round(price * 100);
  return Number.isSafeInteger(cents) ? cents : undefined;
}

// Only expand bare shorthand links. Preserve the exact prerelease or build tag from the upload.
export function apiVersionFilter(value?: string | null) {
  const version = value?.trim().replace(/^v/i, '') ?? '';
  if (/^\d+\.\d+$/.test(version)) return `${version}.0`;
  return /^\d+\.\d+(?:\.\d+)?(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version) ? version : '';
}

// Include published versions even when the first page or current query omits them.
export const publishedApiVersions = ['0.2.1', '0.2.0', '0.1.0'];

export function collectApiVersions(known: string[], plugins: Pick<Plugin, 'api_version'>[]) {
  const versions = new Set(known);
  for (const plugin of plugins) {
    const version = apiVersionFilter(plugin.api_version);
    if (version) versions.add(version);
  }
  return [...versions].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
}
