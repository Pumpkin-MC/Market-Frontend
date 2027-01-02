import { useState, useEffect, useEffectEvent, useRef, useMemo, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api from '../../lib/api';
import SEO from '../../components/SEO';
import PluginCard from '../../components/PluginCard';
import { useAuth } from '../../app/useAuth';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';

import { pluginDescription } from '../../lib/pluginDescription';
import { getPluginUrl } from '../../lib/url';
import type { PluginListItem } from '../../types/plugin';
import '../../styles/store.css';

const PAGE_SIZE = 12;

type PluginListResponse =
    | PluginListItem[]
    | { items?: PluginListItem[]; next_cursor?: string | null; has_more?: boolean }
    | null;

// The hero card is itself a <Link>, so markdown links must not render nested
// anchors; they keep their styling but the whole card stays the click target.
const heroMarkdownComponents = {
    a: ({ children }: { children?: ReactNode }) => <span className="sf-md-link">{children}</span>,
    img: function HeroImage({ src, alt }: { src?: string | Blob; alt?: string }) {
        const { t } = useTranslation();
        const isSafe = typeof src === 'string' && (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/'));
        return isSafe ? <img src={src} alt={alt || t('storeUi.illustration')} loading="lazy" decoding="async" className="sf-md-img" /> : null;
    },
};

const markFirst = (text: string): ReactNode => {
    const i = text.trim().indexOf(' ');
    if (i < 0) return <span className="mark">{text}</span>;
    return <><span className="mark">{text.slice(0, i)}</span>{text.slice(i)}</>;
};

let homeCache: {
    popular: PluginListItem[];
    newest: PluginListItem[];
    all: PluginListItem[];
    nextCursor: string | null;
    hasMore: boolean;
} | null = null;

const HomePage = () => {
    const { t, i18n } = useTranslation();
    const { user } = useAuth();
    const [popular, setPopular] = useState<PluginListItem[]>(homeCache?.popular || []);
    const [newest, setNewest] = useState<PluginListItem[]>(homeCache?.newest || []);
    const [allPlugins, setAllPlugins] = useState<PluginListItem[]>(homeCache?.all || []);
    const [loading, setLoading] = useState(!homeCache);
    const [loadingMore, setLoadingMore] = useState(false);
    const [sectionsFailed, setSectionsFailed] = useState(false);
    const [moreFailed, setMoreFailed] = useState(false);
    const [nextCursor, setNextCursor] = useState<string | null>(homeCache?.nextCursor ?? null);
    const [hasMore, setHasMore] = useState<boolean>(homeCache?.hasMore ?? true);
    const [heroIndex, setHeroIndex] = useState(0);
    const [heroSubImageIndex, setHeroSubImageIndex] = useState(0);

    const popularRef = useRef<HTMLElement | null>(null);
    const newestRef = useRef<HTMLElement | null>(null);
    const fetched = useRef({ popular: !!homeCache?.popular, newest: !!homeCache?.newest, all: !!homeCache?.all });
    const prevUserIdRef = useRef<number | undefined>(user?.id);
    const [sectionsFetched, setSectionsFetched] = useState(!!homeCache?.popular && !!homeCache?.newest);

    const loadSections = async () => {
        setLoading(true);
        setSectionsFailed(false);
        try {
            const [popRes, newRes, allRes] = await Promise.allSettled([
                api.get<PluginListResponse>('/plugins', { params: { sort: 'downloads', limit: 10 } }),
                api.get<PluginListResponse>('/plugins', { params: { sort: 'newest', limit: 10 } }),
                api.get<PluginListResponse>('/plugins', { params: { limit: PAGE_SIZE, paginated: true } })
            ]);

            let popData = popular;
            let newData = newest;
            let allData = allPlugins;
            let cursor = nextCursor;
            let more = hasMore;

            if (popRes.status === 'fulfilled') {
                popData = Array.isArray(popRes.value.data) ? popRes.value.data : (popRes.value.data?.items || []);
                setPopular(popData);
                fetched.current.popular = true;
            } else {
                console.error('Fetch error for home sections (popular):', popRes.reason);
            }

            if (newRes.status === 'fulfilled') {
                newData = Array.isArray(newRes.value.data) ? newRes.value.data : (newRes.value.data?.items || []);
                setNewest(newData);
                fetched.current.newest = true;
            } else {
                console.error('Fetch error for home sections (newest):', newRes.reason);
            }

            if (allRes.status === 'fulfilled') {
                const res = allRes.value;
                const page = Array.isArray(res.data) ? null : res.data;
                allData = page?.items || (Array.isArray(res.data) ? res.data : []);
                cursor = page?.next_cursor || res.headers?.['x-next-cursor'] || null;
                more = page?.has_more ?? (res.headers?.['x-has-more'] === 'true' || allData.length === PAGE_SIZE);
                setAllPlugins(allData);
                setNextCursor(cursor);
                setHasMore(more);
                fetched.current.all = true;
            } else {
                console.error('Fetch error for home sections (all):', allRes.reason);
            }

            setSectionsFetched(fetched.current.popular && fetched.current.newest);

            if (fetched.current.popular && fetched.current.newest && fetched.current.all) {
                homeCache = {
                    popular: popData,
                    newest: newData,
                    all: allData,
                    nextCursor: cursor,
                    hasMore: more,
                };
            } else if (!fetched.current.popular && !fetched.current.newest && !fetched.current.all) {
                setSectionsFailed(true);
            }
        } catch (err) {
            console.error('Fetch error for home sections:', err);
            setSectionsFailed(true);
        } finally {
            setLoading(false);
        }
    };

    const loadSectionsOnMount = useEffectEvent(() => {
        const userChanged = prevUserIdRef.current !== user?.id;
        prevUserIdRef.current = user?.id;

        if (userChanged) {
            homeCache = null;
            fetched.current = { popular: false, newest: false, all: false };
            setSectionsFetched(false);
        } else if (fetched.current.popular && fetched.current.newest && fetched.current.all) {
            return;
        }

        loadSections();
    });

    useEffect(() => {
        loadSectionsOnMount();
    }, []);

    const loadMorePlugins = async () => {
        if (loadingMore || !hasMore || loading || allPlugins.length === 0) return;
        setLoadingMore(true);
        try {
            const params: { limit: number; paginated: boolean; cursor?: string; offset?: number } = { limit: PAGE_SIZE, paginated: true };
            if (nextCursor) {
                params.cursor = nextCursor;
            } else {
                params.offset = allPlugins.length;
            }

            const res = await api.get<PluginListResponse>('/plugins', { params });
            const page = Array.isArray(res.data) ? null : res.data;
            const newItems = page?.items || (Array.isArray(res.data) ? res.data : []);
            const cursor = page?.next_cursor || res.headers?.['x-next-cursor'] || null;
            const more = page?.has_more ?? (res.headers?.['x-has-more'] === 'true' || newItems.length === PAGE_SIZE);

            if (newItems.length === 0) {
                setHasMore(false);
                if (homeCache) homeCache.hasMore = false;
            } else {
                setAllPlugins(prev => {
                    const existingIds = new Set(prev.map((p) => p.id));
                    const uniqueNew = newItems.filter((p) => !existingIds.has(p.id));
                    const updated = [...prev, ...uniqueNew];
                    if (homeCache) {
                        homeCache.all = updated;
                        homeCache.nextCursor = cursor;
                        homeCache.hasMore = more;
                    }
                    return updated;
                });
                setNextCursor(cursor);
                setHasMore(more);
            }
        } catch (err) {
            console.error('Failed to load more plugins:', err);
            setMoreFailed(true);
        } finally {
            setLoadingMore(false);
        }
    };

    const observerTarget = useInfiniteScroll(
        loadMorePlugins,
        hasMore && !loading && !loadingMore && !moreFailed && !sectionsFailed && allPlugins.length > 0
    );

    const featuredPlugins = useMemo(() => popular.slice(0, 5), [popular]);

    useEffect(() => {
        if (featuredPlugins.length <= 1) return;
        const timer = setInterval(() => {
            setHeroIndex((prev) => (prev + 1) % featuredPlugins.length);
            setHeroSubImageIndex(0);
        }, 6000);
        return () => clearInterval(timer);
    }, [featuredPlugins.length]);

    const activeFeatured = featuredPlugins[heroIndex];

    const featuredImages = useMemo(() => {
        if (!activeFeatured) return [];
        const imgs = [];
        if (activeFeatured.preview_path) imgs.push(activeFeatured.preview_path);
        if (activeFeatured.screenshots && activeFeatured.screenshots.length > 0) {
            imgs.push(...activeFeatured.screenshots);
        }
        return imgs;
    }, [activeFeatured]);

    const activeImage = featuredImages[heroSubImageIndex] || featuredImages[0];

    const getDesc = (translated?: Record<string, string> | string) =>
        pluginDescription(translated, i18n.language) || activeFeatured?.description || '';

    if (loading && popular.length === 0) {
        return (
            <div className="sf-loader">
                <span className="loading" />
                <p className="small">{t('storeUi.discovering')}</p>
            </div>
        );
    }

    const isSale = activeFeatured?.sale_active && (activeFeatured.sale_discount_percent ?? 0) > 0;
    const shelf = (title: string, items: PluginListItem[], ref?: Ref<HTMLElement>, surface?: boolean) => (
        <section className={`band${surface ? ' band-surface' : ''}`} ref={ref}>
            <div className="page sect">
                <h2 className="sect-title">{markFirst(title)}</h2>
                {items.length > 0 ? (
                    <div className="catalogue">
                        {items.map((plugin) => <PluginCard key={plugin.id} plugin={plugin} />)}
                    </div>
                ) : (
                    <p className="small">{t('home.no_plugins')}</p>
                )}
            </div>
        </section>
    );

    return (
        <>
            <SEO
                title={t('storeUi.home')}
                description={t('storeUi.home_description')}
            />

            {activeFeatured && (
                <section className="band">
                    <div className="page">
                        <Link to={getPluginUrl(activeFeatured)} className="feature sf-feature">
                            <div className="feature-cover">
                                {activeImage ? (
                                    <img src={activeImage} alt={activeFeatured.name} />
                                ) : (
                                    <div className="placeholder">
                                        <span className="avatar">{activeFeatured.name.charAt(0).toUpperCase()}</span>
                                    </div>
                                )}
                                {activeFeatured.type !== 'free' && isSale && (
                                    <div className="entry-flags">
                                        <span className="sticker">{t('storeUi.discount', { percent: activeFeatured.sale_discount_percent })}</span>
                                    </div>
                                )}
                            </div>

                            <div className="feature-body">
                                <span className="sticker sticker-success">{t('storeUi.trending')}</span>
                                <h2 className="display-2 sf-feature-name" title={activeFeatured.name}>{activeFeatured.name}</h2>
                                <p className="entry-by">{t('storeUi.by')} <strong>{activeFeatured.dev_name}</strong></p>

                                <div className="sf-thumbs">
                                    {[0, 1, 2, 3].map((idx) => {
                                        const src = featuredImages.length > 1 ? featuredImages[idx] : undefined;
                                        return src ? (
                                            <span
                                                key={src + idx}
                                                data-active={idx === heroSubImageIndex || undefined}
                                                onMouseEnter={(e) => {
                                                    e.preventDefault();
                                                    setHeroSubImageIndex(idx);
                                                }}
                                            >
                                                <img src={src} alt={t('storeUi.thumbnail')} />
                                            </span>
                                        ) : (
                                            <span key={idx} data-empty />
                                        );
                                    })}
                                </div>

                                <div className="sf-feature-desc sf-md">
                                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={heroMarkdownComponents}>
                                        {(activeFeatured.translated_descriptions
                                            ? getDesc(activeFeatured.translated_descriptions)
                                            : activeFeatured.description) || t('storeUi.default_description')}
                                    </ReactMarkdown>
                                </div>

                                <dl className="specs">
                                    <dt>{t('plugin.downloads')}</dt><dd>{(activeFeatured.downloads || 0).toLocaleString(i18n.language)}</dd>
                                    <dt>{t('plugin.version')}</dt><dd className="mono">{activeFeatured.version ? `v${activeFeatured.version}` : '—'}</dd>
                                </dl>

                                <div className="row sf-feature-foot">
                                    {activeFeatured.type === 'free' ? (
                                        <span className="cost cost-free cost-lg">{t('plugin.free')}</span>
                                    ) : isSale ? (
                                        <span className="cost cost-sale cost-lg">
                                            <s>€{((activeFeatured.price_cents || 0) / 100).toFixed(2)}</s>
                                            €{(Math.round((activeFeatured.price_cents || 0) * (1 - (activeFeatured.sale_discount_percent ?? 0) / 100)) / 100).toFixed(2)}
                                        </span>
                                    ) : (
                                        <span className="cost cost-lg">€{((activeFeatured.price_cents || 0) / 100).toFixed(2)}</span>
                                    )}
                                    <span className="spacer" />
                                    <span className="button button-primary">{t('storeUi.view_plugin')}<ArrowRight /></span>
                                </div>
                            </div>
                        </Link>

                        <div className="feature-steps">
                            {featuredPlugins.map((item, idx) => (
                                <button
                                    key={item.id}
                                    className="feature-step sf-feature-step"
                                    aria-current={idx === heroIndex}
                                    onClick={() => {
                                        setHeroIndex(idx);
                                        setHeroSubImageIndex(0);
                                    }}
                                >
                                    <span className="num">{String(idx + 1).padStart(2, '0')}</span>
                                    <span>{item.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <div id="browse">
                {shelf(t('home.trending'), popular.slice(0, 10), popularRef, true)}
                {shelf(t('home.latest'), newest.slice(0, 10), newestRef)}

                <section className="band band-surface">
                    <div className="page sect">
                        <h2 className="sect-title">{markFirst(t('home.all_plugins'))}</h2>
                        {allPlugins.length > 0 ? (
                            <div className="catalogue">
                                {allPlugins.map((plugin) => (
                                    <PluginCard key={plugin.id} plugin={plugin} />
                                ))}
                            </div>
                        ) : (
                            !loading && <p className="small">{t('home.no_plugins')}</p>
                        )}

                        <div ref={observerTarget} className="sf-sentinel" />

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

                        {sectionsFailed && popular.length === 0 && newest.length === 0 && allPlugins.length === 0 && (
                            <div className="row sf-more">
                                <button className="button button-primary" onClick={loadSections}>{t('storeUi.retry_plugins')}</button>
                            </div>
                        )}

                        {!hasMore && allPlugins.length > 0 && (
                            <span className="sticker sticker-fg sf-end">{t('storeUi.end')}</span>
                        )}

                        {(sectionsFetched && popular.length === 0 && newest.length === 0 && allPlugins.length === 0) && (
                            <div className="blank">
                                <p className="h2">{t('storeUi.empty')}</p>
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </>
    );
};

export default HomePage;