import { expect, test } from 'bun:test';
import { apiVersionFilter, collectApiVersions, publishedApiVersions, updatePluginSearch } from '../src/features/store/pluginSearch.ts';

test('the API filter uses the exact patch version expected by the market', () => {
  expect(apiVersionFilter('v0.2')).toBe('0.2.0');
  expect(apiVersionFilter('0.2.1')).toBe('0.2.1');
  expect(apiVersionFilter(' V1.0.0-rc.1+42 ')).toBe('1.0.0-rc.1+42');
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
