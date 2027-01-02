import { useState, useEffect, useMemo, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { categoryOptions } from '../../lib/categories';
import api from '../../lib/api';
import type { AxiosResponse } from 'axios';
import type { PluginListItem } from '../../types/plugin';
import {
  apiVersionFilter,
  collectApiVersions,
  priceInCents,
  publishedApiVersions,
  updatePluginSearch,
  type PluginSearchChanges,
} from './pluginSearch';
import { ApiVersionFilter } from './ApiVersionFilter';
import { useSearchDraft } from './useSearchDraft';
import SEO from '../../components/SEO';
import PluginCard from '../../components/PluginCard';
import { Select } from '../../components/Select';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';
import '../../styles/store.css';

const PAGE_SIZE = 24;

type SearchResponse = PluginListItem[] | { items: PluginListItem[]; has_more?: boolean };

const readPage = ({ data, headers }: AxiosResponse<SearchResponse>) => {
  const items = Array.isArray(data) ? data : data.items;
  const more = Array.isArray(data) ? undefined : data.has_more;
  const header = headers['x-has-more'];
  return {
    items,
    more: items.length > 0 && (more ?? (header == null ? items.length === PAGE_SIZE : header === 'true')),
  };
};

const SearchPage = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || '';
  const category = searchParams.get('category') || '';
  const apiVersion = apiVersionFilter(searchParams.get('api_version'));
  const type = searchParams.get('type') || '';
  const [minPrice, setMinPrice] = useSearchDraft(searchParams.get('min_price') ?? '');
  const [maxPrice, setMaxPrice] = useSearchDraft(searchParams.get('max_price') ?? '');

  const [plugins, setPlugins] = useState<PluginListItem[]>([]);
  const [knownVersions, setKnownVersions] = useState(publishedApiVersions);
  const apiVersions = apiVersion && !knownVersions.includes(apiVersion)
    ? [apiVersion, ...knownVersions]
    : knownVersions;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const offset = useRef(0);

  const changeFilters = (changes: PluginSearchChanges) => {
    if (changes.min_price !== undefined) setMinPrice(changes.min_price);
    if (changes.max_price !== undefined) setMaxPrice(changes.max_price);
    setSearchParams(updatePluginSearch(searchParams, changes), { replace: true });
  };

  const filters = useMemo(() => ({
    q: searchQuery || undefined,
    sort: sort || undefined,
    category: category || undefined,
    api_version: apiVersion || undefined,
    type: type || undefined,
    min_price: priceInCents(minPrice),
    max_price: priceInCents(maxPrice),
    paginated: true,
    limit: PAGE_SIZE,
  }), [searchQuery, sort, category, apiVersion, type, minPrice, maxPrice]);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;

    const fetchPlugins = async () => {
      setLoading(true);
      setError(false);
      setMoreFailed(false);
      setLoadingMore(false);
      try {
        const page = readPage(await api.get<SearchResponse>('/plugins', { params: filters, signal }));
        if (signal.aborted) return;
        offset.current = page.items.length;
        setPlugins(page.items);
        setKnownVersions(known => collectApiVersions(known, page.items));
        setHasMore(page.more);
      } catch (err) {
        if (signal.aborted) return;
        console.error('Error fetching plugins:', err);
        setError(true);
        setPlugins([]);
        setHasMore(false);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };

    fetchPlugins();
    return () => controller.abort();
  }, [filters]);

  const loadMore = async () => {
    const signal = request.current?.signal;
    if (!signal || signal.aborted || loadingMore) return;
    setLoadingMore(true);
    try {
      const params = { ...filters, offset: offset.current };
      const page = readPage(await api.get<SearchResponse>('/plugins', { params, signal }));
      if (signal.aborted) return;
      offset.current += page.items.length;
      const seen = new Set(plugins.map(p => p.id));
      const additions = page.items.filter(p => !seen.has(p.id));
      setPlugins(prev => [...prev, ...additions]);
      setKnownVersions(known => collectApiVersions(known, page.items));
      setHasMore(page.more && additions.length > 0);
    } catch (err) {
      if (signal.aborted) return;
      console.error('Failed to load more plugins:', err);
      setMoreFailed(true);
    } finally {
      if (!signal.aborted) setLoadingMore(false);
    }
  };

  const sentinel = useInfiniteScroll(loadMore, hasMore && !loading && !loadingMore && !moreFailed);

  const clearFilters = () => changeFilters({
    category: '', api_version: '', type: '', min_price: '', max_price: '',
  });

  return (
    <div className="page sf-search-layout">
      <SEO
        title={searchQuery ? t('storeUi.search_title', { query: searchQuery }) : t('home.all_plugins')}
        description={searchQuery
          ? t('storeUi.search_description_query', { query: searchQuery })
          : t('storeUi.search_description')}
      />

      <aside className="panel sf-filters">
        <div className="panel-head">
          <h2 className="h3">{t('storeUi.filters')}</h2>
          <button className="button button-ghost button-sm" onClick={clearFilters}>{t('storeUi.clear_all')}</button>
        </div>
        <div className="panel-body fields">
          <label className="field">
            <span className="field-label" id="sf-filter-category">{t('plugin.category')}</span>
            <Select
              options={[{ value: '', label: t('home.filter_all') }, ...categoryOptions()]}
              value={category}
              onChange={category => changeFilters({ category })}
              aria-labelledby="sf-filter-category"
            />
          </label>

          <ApiVersionFilter
            versions={apiVersions}
            value={apiVersion}
            onChange={api_version => changeFilters({ api_version })}
          />

          <label className="field">
            <span className="field-label" id="sf-filter-type">{t('storeUi.license_type')}</span>
            <Select
              options={[
                { value: '', label: t('storeUi.all_types') },
                { value: 'free', label: t('plugin.free') },
                { value: 'paid', label: t('studio.plugins.filter_paid') },
                { value: 'adwall', label: t('storeUi.adwall') },
              ]}
              value={type}
              onChange={type => changeFilters({ type })}
              aria-labelledby="sf-filter-type"
            />
          </label>

          <div className="field">
            <span className="field-label">{t('storeUi.price_range')}</span>
            <div className="sf-range">
              <span className="control">
                <input
                  id="searchMinPrice"
                  name="minPrice"
                  className="input num"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={t('storeUi.min_price')}
                  aria-label={t('storeUi.min_price')}
                  value={minPrice}
                  onChange={e => changeFilters({ min_price: e.target.value })}
                />
              </span>
              <span className="muted">-</span>
              <span className="control">
                <input
                  id="searchMaxPrice"
                  name="maxPrice"
                  className="input num"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={t('storeUi.max_price')}
                  aria-label={t('storeUi.max_price')}
                  value={maxPrice}
                  onChange={e => changeFilters({ max_price: e.target.value })}
                />
              </span>
            </div>
          </div>
        </div>
      </aside>

      <section className="sect">
        <div className="row sf-results-head">
          <div className="stack">
            <h1 className="display-2"><Trans i18nKey="storeUi.all_plugins_heading" components={{ mark: <span className="mark" /> }} /></h1>
            <span className="label">{t('storeUi.results_count', { total: `${plugins.length}${hasMore ? '+' : ''}` })}</span>
          </div>
          <span className="spacer" />
          <label className="field sf-sort">
            <span className="field-label" id="sort-by">{t('storeUi.sort_by')}</span>
            <Select
              options={[
                { value: '', label: t('home.sort_newest') },
                { value: 'downloads', label: t('home.sort_popular') },
                { value: 'name-asc', label: t('storeUi.name_asc') },
                { value: 'name-desc', label: t('storeUi.name_desc') },
                { value: 'price-asc', label: t('home.sort_price_low') },
                { value: 'price-desc', label: t('home.sort_price_high') },
              ]}
              value={sort}
              onChange={sort => changeFilters({ sort })}
              aria-labelledby="sort-by"
            />
          </label>
        </div>

        {error && (
          <div className="notice notice-danger">
            <span className="mark-box mark-box-danger"><CircleAlert /></span>
            <p className="notice-text">{t('storeUi.search_error')}</p>
          </div>
        )}

        {loading ? (
          <div className="sf-loader">
            <span className="loading" />
            <p className="small">{t('storeUi.searching')}</p>
          </div>
        ) : plugins.length > 0 ? (
          <>
            <div className="catalogue">
              {plugins.map((plugin) => (
                <PluginCard key={plugin.id} plugin={plugin} showApiVersion />
              ))}
            </div>
            <div ref={sentinel} className="sf-sentinel" />
            {loadingMore && (
              <div className="row sf-more">
                <span className="loading" />
                <span className="small">{t('storeUi.loading_more')}</span>
              </div>
            )}
            {moreFailed && (
              <div className="row sf-more">
                <button className="button" onClick={() => setMoreFailed(false)}>{t('storeUi.retry')}</button>
              </div>
            )}
          </>
        ) : (
          <div className="blank">
            <p className="h2">
              {searchQuery
                ? t('storeUi.no_search_results')
                : t('home.no_plugins')
              }
            </p>
            <button className="button" onClick={clearFilters}>{t('storeUi.clear_filters')}</button>
          </div>
        )}
      </section>
    </div>
  );
};

export default SearchPage;
