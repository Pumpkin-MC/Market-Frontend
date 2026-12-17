import { expect, test } from 'bun:test';
import {
  apiVersionFilter,
  collectApiVersions,
  pluginSearchParams,
  priceInCents,
  publishedApiVersions,
  updatePluginSearch,
} from '../src/features/store/pluginSearch.ts';

test('the API filter uses the exact patch version expected by the market', () => {
  expect(apiVersionFilter('v0.2')).toBe('0.2.0');
  expect(apiVersionFilter('0.2.1')).toBe('0.2.1');
  expect(apiVersionFilter(' V1.0.0 ')).toBe('1.0.0');
  expect(apiVersionFilter(null)).toBe('');
  expect(apiVersionFilter('unknown')).toBe('');
});

test('the version list keeps rare API versions, ignores plugin releases and sorts numerically', () => {
  const versions = collectApiVersions(publishedApiVersions, [
    { version: '9.1.1', api_version: null },
    { api_version: '0.10.0' },
    { api_version: 'v0.2' },
    { api_version: '0.2.0' },
  ]);
  expect(versions).toContain('0.2.1');
  expect(versions).not.toContain('9.1.1');
  expect(versions.filter(v => v === '0.2.0')).toHaveLength(1);
  expect(versions.indexOf('0.10.0')).toBeLessThan(versions.indexOf('0.2.1'));
  expect(collectApiVersions(versions, [{ api_version: '0.1.0' }])).toContain('0.10.0');
});

test('changing or clearing search terms preserves the selected API version and other filters', () => {
  const initial = new URLSearchParams('category=Economy&sort=downloads&type=free&min_price=1');
  const filtered = updatePluginSearch(initial, { api_version: '0.2.1' });
  expect(initial.has('api_version')).toBe(false);
  const withQuery = updatePluginSearch(filtered, { q: '插件 & 工具' });
  expect(new URLSearchParams(withQuery.toString()).get('q')).toBe('插件 & 工具');
  expect(updatePluginSearch(withQuery, { q: '' }).toString()).toBe(filtered.toString());
  expect(updatePluginSearch(filtered, { api_version: '' }).toString()).toBe(initial.toString());
});

test('prereleases are ignored in direct links and API version options', () => {
  const tags = ['0.3-rc.1', 'v0.3.0-alpha', '0.3.0-beta.2', '0.3-rc.1+42', ' V1.0.0-rc.1+42 '];
  for (const tag of tags) expect(apiVersionFilter(tag)).toBe('');
  const plugins = tags.map(api_version => ({ api_version }));
  expect(collectApiVersions(['0.2.1'], plugins)).toEqual(['0.2.1']);
});

test('API versions with build metadata are ignored in direct links and filter options', () => {
  const tags = ['0.3+42', '0.3.0+42', 'v0.3.0+build-42', ' V1.0.0+build.42 '];
  for (const tag of tags) {
    const search = new URLSearchParams({ api_version: tag });
    expect(apiVersionFilter(new URLSearchParams(search.toString()).get('api_version'))).toBe('');
  }
  const plugins = tags.map(api_version => ({ api_version }));
  expect(collectApiVersions([], plugins)).toEqual([]);
});

test('the search bar keeps filters on every matching route and ignores other pages', () => {
  const search = '?q=old&api_version=0.2.0&category=Economy';
  for (const pathname of ['/search', '/search/', '/Search']) {
    const current = pluginSearchParams({ pathname, search });
    expect(current.get('q')).toBe('old');
    const next = updatePluginSearch(current, { q: 'changed' });
    expect(next.get('api_version')).toBe('0.2.0');
    expect(updatePluginSearch(next, { q: '' }).toString()).toBe('api_version=0.2.0&category=Economy');
  }
  expect(pluginSearchParams({ pathname: '/search/other', search })).toBeNull();
  expect(pluginSearchParams({ pathname: '/', search })).toBeNull();
});

test('price filters keep cents, including amounts that round down in floating point', () => {
  expect(priceInCents('12.99')).toBe(1299);
  expect(priceInCents('0.29')).toBe(29);
  expect(priceInCents('1.2')).toBe(120);
  expect(priceInCents('0')).toBe(0);
  for (const value of ['', ' ', 'invalid', '-1', 'Infinity']) {
    expect(priceInCents(value)).toBeUndefined();
  }
});
