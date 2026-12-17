import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowBigUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Globe,
  Plus,
  Search,
  Server,
  Smartphone,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/auth';
import SEO from '../../components/SEO';
import { Select } from '../../components/Select';
import api from '../../lib/api';
import {
  getAccountsUrl,
  getServerDetailPath,
  useCrossSubdomainSso,
} from '../../lib/domains';
import { regionName } from '../../lib/regions';
import { serverTagLabel } from './format';
import { ServerTagBadge } from './ServerTagBadge';
import {
  MAX_SERVER_TAGS,
  SERVER_TAGS,
  SERVER_TAG_CATEGORIES,
  SERVER_TAG_MAP,
  type PublicServerCard,
  type PublicServersListResponse,
  type ServerTagCategory,
} from './constants';
import '../../styles/store.css';
import '../../styles/servers.css';

const PAGE_LIMIT = 20;

function parseSelectedTagsFromUrl(params: URLSearchParams): string[] {
  const out: string[] = [];
  for (const raw of [params.get('tags'), params.get('tag')]) {
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const clean = part.trim().toLowerCase();
      if (clean && SERVER_TAG_MAP[clean] && !out.includes(clean)) {
        out.push(clean);
        if (out.length >= MAX_SERVER_TAGS) return out;
      }
    }
  }
  return out;
}

const ServersHomePage = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const sortOptions = [
    { value: 'popular', label: t('serversUi.sortPopular') },
    { value: 'players', label: t('serversUi.sortPlayers') },
    { value: 'upvotes', label: t('serversUi.sortUpvotes') },
    { value: 'newest', label: t('serversUi.sortNewest') },
  ];
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const sso = useCrossSubdomainSso();

  const initialQ = searchParams.get('q') || '';
  const selectedTags = useMemo(() => parseSelectedTagsFromUrl(searchParams), [searchParams]);
  const selectedTagsKey = selectedTags.join(',');
  const onlineOnly = searchParams.get('status') === 'online';
  const bedrockOnly = searchParams.get('edition') === 'bedrock';
  const sort = searchParams.get('sort') || 'popular';
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);

  const [searchInput, setSearchInput] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(initialQ);
  const [tagTab, setTagTab] = useState<'popular' | ServerTagCategory | 'all'>('popular');

  const [data, setData] = useState<PublicServersListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [upvotingId, setUpvotingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const updateFilterParam = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, val] of Object.entries(updates)) {
        if (!val) {
          next.delete(key);
        } else {
          next.set(key, val);
        }
      }
      if ('tags' in updates) {
        next.delete('tag');
      }
      if (!('page' in updates)) {
        next.delete('page');
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const handleToggleTagFilter = useCallback(
    (tag: string) => {
      const nextTags = selectedTags.includes(tag)
        ? selectedTags.filter((t) => t !== tag)
        : [...selectedTags, tag].slice(0, MAX_SERVER_TAGS);
      updateFilterParam({ tags: nextTags.length > 0 ? nextTags.join(',') : null });
    },
    [selectedTags, updateFilterParam]
  );

  useEffect(() => {
    const currentQ = searchParams.get('q') || '';
    if (debouncedQ !== currentQ) {
      updateFilterParam({ q: debouncedQ || null });
    }
  }, [debouncedQ, searchParams, updateFilterParam]);

  const fetchDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<PublicServersListResponse>('/servers', {
        params: {
          q: debouncedQ || undefined,
          tags: selectedTagsKey || undefined,
          status: onlineOnly ? 'online' : undefined,
          edition: bedrockOnly ? 'bedrock' : undefined,
          sort,
          page,
          limit: PAGE_LIMIT,
        },
      });
      setData(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.error || '');
    } finally {
      setLoading(false);
    }
  }, [bedrockOnly, debouncedQ, onlineOnly, page, selectedTagsKey, sort]);

  useEffect(() => {
    void fetchDirectory();
  }, [fetchDirectory]);

  const visibleFilterTags = useMemo(() => {
    if (tagTab === 'popular') {
      return SERVER_TAGS.filter((t) => t.featured);
    }
    if (tagTab === 'all') {
      return SERVER_TAGS;
    }
    return SERVER_TAGS.filter((t) => t.category === tagTab);
  }, [tagTab]);

  const handleCopyAddress = (publicId: string, address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedId(publicId);
    setTimeout(() => {
      setCopiedId((prev) => (prev === publicId ? null : prev));
    }, 2000);
  };

  const handleToggleUpvote = async (srv: PublicServerCard) => {
    if (!user) {
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}` },
      });
      return;
    }
    if (upvotingId) return;
    setUpvotingId(srv.publicId);
    try {
      const res = await api.post<{ upvoted: boolean; upvotesCount: number }>(
        `/servers/${srv.publicId}/upvote`
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              servers: prev.servers.map((item) =>
                item.publicId === srv.publicId
                  ? {
                      ...item,
                      hasUpvoted: res.data.upvoted,
                      upvotesCount: res.data.upvotesCount,
                    }
                  : item
              ),
            }
          : prev
      );
    } catch (err: any) {
      alert(err?.response?.data?.error || t('serversUi.upvoteFailed'));
    } finally {
      setUpvotingId(null);
    }
  };

  const listServerHref = sso ? getAccountsUrl('/settings?tab=servers') : '/settings?tab=servers';
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const hasActiveFilters =
    Boolean(debouncedQ) || selectedTags.length > 0 || onlineOnly || bedrockOnly;

  return (
    <>
      <SEO
        title={t('serversUi.seoTitle')}
        description={t('serversUi.seoDescription')}
      />

      <section className="band">
        <div className="page">
          <div className="sv-hero">
            <div className="stack" style={{ '--gap': '10px' } as React.CSSProperties}>
              <h1 className="display-2">
                <Trans i18nKey="serversUi.title" components={{ highlight: <span className="mark" /> }} />
              </h1>
              <p className="lede">
                <Trans i18nKey="serversUi.intro" components={{ strong: <strong /> }} />
              </p>
            </div>

            <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
              {sso ? (
                <a href={listServerHref} className="button button-primary brutal">
                  <Plus size={16} /> {t('serversUi.listServer')}
                </a>
              ) : (
                <Link to={listServerHref} className="button button-primary brutal">
                  <Plus size={16} /> {t('serversUi.listServer')}
                </Link>
              )}
            </div>
          </div>

          <div className="sv-stats">
            <div className="sv-stat">
              <span className="label">{t('serversUi.onlineServers')}</span>
              <span className="sv-stat-val">
                <span
                  className="dot"
                  style={{ background: 'var(--success)', width: 10, height: 10 }}
                />
                {(data?.stats.onlineServers ?? 0).toLocaleString(i18n.language)}
              </span>
              <span className="small muted">{t('serversUi.heartbeatHint')}</span>
            </div>

            <div className="sv-stat">
              <span className="label">{t('serversUi.playersNow')}</span>
              <span className="sv-stat-val">
                <Users size={22} className="pumpkin" />
                {(data?.stats.onlinePlayers ?? 0).toLocaleString(i18n.language)}
              </span>
              <span className="small muted">{t('serversUi.listedHint')}</span>
            </div>

            <div className="sv-stat">
              <span className="label">{t('serversUi.listedServers')}</span>
              <span className="sv-stat-val">
                <Server size={22} className="pumpkin" />
                {(data?.stats.totalServers ?? 0).toLocaleString(i18n.language)}
              </span>
              <span className="small muted">{t('serversUi.linkedHint')}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="band band-surface">
        <div className="page stack" style={{ '--gap': '1.25rem' } as React.CSSProperties}>
          {/* Search & Sort Controls */}
          <div className="sv-toolbar">
            <label className="search">
              <Search />
              <input
                type="search"
                className="input"
                placeholder={t('serversUi.searchPlaceholder')}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </label>

            <button
              type="button"
              className="sv-tag-chip"
              aria-pressed={onlineOnly}
              onClick={() => updateFilterParam({ status: onlineOnly ? null : 'online' })}
            >
              <span
                className="dot"
                style={{
                  background: onlineOnly ? 'var(--on-pumpkin)' : 'var(--success)',
                }}
              />
              {t('serversUi.onlineOnly')}
            </button>

            <button
              type="button"
              className="sv-tag-chip"
              aria-pressed={bedrockOnly}
              onClick={() => updateFilterParam({ edition: bedrockOnly ? null : 'bedrock' })}
            >
              <Smartphone size={13} /> {t('serversUi.bedrockOnly')}
            </button>

            <Select
              options={sortOptions}
              value={sort}
              onChange={(nextSort) => updateFilterParam({ sort: nextSort })}
              aria-label={t('serversUi.sort')}
            />
          </div>

          {/* Categorized Multi-Tag Filter Box */}
          <div className="sv-filter-box" role="region" aria-label={t('serversUi.filterByTags')}>
            <div className="sv-cat-tabs" role="tablist" aria-label={t('serversUi.categories')}>
              <button
                type="button"
                role="tab"
                className="sv-cat-tab"
                aria-selected={tagTab === 'popular'}
                aria-pressed={tagTab === 'popular'}
                onClick={() => setTagTab('popular')}
              >
                {t('serversUi.popular')}
              </button>
              {SERVER_TAG_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  className="sv-cat-tab"
                  aria-selected={tagTab === cat.id}
                  aria-pressed={tagTab === cat.id}
                  onClick={() => setTagTab(cat.id)}
                >
                  {t(cat.labelKey)}
                </button>
              ))}
              <button
                type="button"
                role="tab"
                className="sv-cat-tab"
                aria-selected={tagTab === 'all'}
                aria-pressed={tagTab === 'all'}
                onClick={() => setTagTab('all')}
              >
                {t('serversUi.allTags', { total: SERVER_TAGS.length })}
              </button>
            </div>

            <div className="sv-tags">
              {visibleFilterTags.map((tag) => (
                <ServerTagBadge
                  key={tag.value}
                  tag={tag.value}
                  size="md"
                  active={selectedTags.includes(tag.value)}
                  count={data?.tagCounts?.[tag.value]}
                  onClick={() => handleToggleTagFilter(tag.value)}
                />
              ))}
            </div>

            {selectedTags.length > 0 && (
              <div className="sv-active-filters">
                <span className="small muted">{t('serversUi.matchingTags')}</span>
                {selectedTags.map((tagVal) => (
                  <ServerTagBadge
                    key={tagVal}
                    tag={tagVal}
                    size="sm"
                    active
                    removable
                    onClick={() => handleToggleTagFilter(tagVal)}
                  />
                ))}
                <button
                  type="button"
                  className="button button-ghost button-sm"
                  onClick={() => updateFilterParam({ tags: null })}
                >
                  <X size={13} /> {t('serversUi.clearTags')}
                </button>
              </div>
            )}
          </div>

          {error !== null && (
            <div className="notice notice-danger">
              <p className="notice-text">{error || t('serversUi.loadFailed')}</p>
            </div>
          )}

          {loading && !data ? (
            <div className="sf-loader">
              <span className="loading" />
              <p className="small">{t('serversUi.loading')}</p>
            </div>
          ) : !data || data.servers.length === 0 ? (
            <div className="panel">
              <div className="blank">
                <Server size={36} className="pumpkin" />
                <p className="h2">
                  {hasActiveFilters ? (
                    <>
                      <Trans i18nKey="serversUi.noResults" components={{ highlight: <span className="mark" /> }} />
                    </>
                  ) : (
                    <>
                      <Trans i18nKey="serversUi.firstServer" components={{ highlight: <span className="mark" /> }} />
                    </>
                  )}
                </p>
                <p className="small" style={{ maxWidth: '44ch' }}>
                  {hasActiveFilters ? (
                    t('serversUi.filterHint')
                  ) : (
                    <>
                      <Trans i18nKey="serversUi.listHint" components={{ code: <code /> }} />
                    </>
                  )}
                </p>
                <div className="row" style={{ gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => {
                        setSearchInput('');
                        setDebouncedQ('');
                        setSearchParams({}, { replace: true });
                      }}
                    >
                      {t('serversUi.clearFilters')}
                    </button>
                  )}
                  {sso ? (
                    <a href={listServerHref} className="button button-primary">
                      <Terminal size={15} /> {t('serversUi.linkAndList')}
                    </a>
                  ) : (
                    <Link to={listServerHref} className="button button-primary">
                      <Terminal size={15} /> {t('serversUi.linkAndList')}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="sv-list">
                {data.servers.map((srv) => {
                  const detailPath = getServerDetailPath(srv.publicId, srv.slug);
                  const isCopied = copiedId === srv.publicId;
                  const visibleCardTags = srv.tags.slice(0, 4);
                  const extraTagsCount = Math.max(0, srv.tags.length - visibleCardTags.length);

                  return (
                    <article key={srv.publicId} className="sv-card">
                      <Link to={detailPath} className="sv-icon" aria-label={srv.name}>
                        {srv.iconUrl ? (
                          <img src={srv.iconUrl} alt={t('serversUi.iconAlt', { name: srv.name })} loading="lazy" />
                        ) : (
                          srv.name.charAt(0).toUpperCase()
                        )}
                      </Link>

                      <div className="sv-card-body">
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <Link to={detailPath} className="sv-card-title">
                            {srv.name}
                          </Link>
                          <span
                            className={`sticker sticker-sm ${srv.isOnline ? 'sticker-success' : ''}`}
                          >
                            <span
                              className="dot"
                              style={{
                                background: srv.isOnline ? 'var(--on-pumpkin)' : 'var(--muted)',
                              }}
                            />
                            {srv.isOnline
                              ? t('serversUi.playerCount', { online: srv.onlinePlayers, max: srv.maxPlayers })
                              : t('serversUi.offline')}
                          </span>
                          {srv.bedrockAddress && !srv.tags.includes('crossplay') && (
                            <span className="tag tag-info" title={t('serversUi.bedrockAddress', { address: srv.bedrockAddress })}>
                              {t('serversUi.crossplay')}
                            </span>
                          )}
                        </div>

                        <p className="sv-card-tagline">{srv.tagline}</p>

                        <div className="sv-card-meta small">
                          {visibleCardTags.map((tag) => (
                            <ServerTagBadge
                              key={tag}
                              tag={tag}
                              size="sm"
                              active={selectedTags.includes(tag)}
                              onClick={() => handleToggleTagFilter(tag)}
                            />
                          ))}
                          {extraTagsCount > 0 && (
                            <Link
                              to={detailPath}
                              className="tag tag-fg"
                              style={{ textDecoration: 'none' }}
                              title={new Intl.ListFormat(i18n.language, { type: 'unit' }).format(
                                srv.tags.slice(4).map((tag) => serverTagLabel(tag, t))
                              )}
                            >
                              +{extraTagsCount}
                            </Link>
                          )}
                          {srv.minecraftVersion && (
                            <span className="muted mono">MC {srv.minecraftVersion}</span>
                          )}
                          {(srv.countryName || srv.country) && (
                            <span className="muted">
                              <Globe
                                size={12}
                                style={{ verticalAlign: '-2px', marginRight: 4 }}
                              />
                              {regionName(srv, i18n.language)}
                            </span>
                          )}
                          <span className="muted">{t('serversUi.byOwner', { user: srv.ownerUsername })}</span>
                        </div>
                      </div>

                      <div className="sv-card-actions">
                        <button
                          type="button"
                          className="sv-ip-btn"
                          onClick={() => handleCopyAddress(srv.publicId, srv.javaAddress)}
                          title={isCopied ? t('serversUi.copied') : t('serversUi.copyJava')}
                        >
                          <span>{srv.javaAddress}</span>
                          {isCopied ? (
                            <Check size={14} style={{ color: 'var(--success)' }} />
                          ) : (
                            <Copy size={14} className="muted" />
                          )}
                        </button>

                        <button
                          type="button"
                          className="sv-upvote-btn"
                          data-active={srv.hasUpvoted}
                          aria-pressed={srv.hasUpvoted}
                          disabled={upvotingId === srv.publicId}
                          onClick={() => void handleToggleUpvote(srv)}
                          title={
                            user
                              ? srv.hasUpvoted
                                ? t('serversUi.removeUpvote')
                                : t('serversUi.upvoteServer')
                              : t('serversUi.signInToUpvote')
                          }
                        >
                          <ArrowBigUp size={18} />
                          <span>{srv.upvotesCount.toLocaleString(i18n.language)}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div
                  className="row"
                  style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}
                >
                  <span className="small muted">
                    {t('serversUi.page', {
                      page: data.page,
                      pages: totalPages,
                      total: data.total.toLocaleString(i18n.language),
                    })}
                  </span>
                  <div className="row" style={{ gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="button button-sm"
                      disabled={data.page <= 1}
                      onClick={() => updateFilterParam({ page: String(data.page - 1) })}
                    >
                      <ChevronLeft size={15} /> {t('serversUi.previous')}
                    </button>
                    <button
                      type="button"
                      className="button button-sm"
                      disabled={data.page >= totalPages}
                      onClick={() => updateFilterParam({ page: String(data.page + 1) })}
                    >
                      {t('serversUi.next')} <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
};

export default ServersHomePage;
