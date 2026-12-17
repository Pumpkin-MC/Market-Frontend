import SEO from '../../components/SEO';
import { useMemo, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnalytics } from './useAnalytics';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Settings, Plus, ExternalLink, Search, BarChart2, Package, CheckCircle, X, AlertTriangle, Check } from 'lucide-react';
import { categoryLabel, categoryOptions } from '../../lib/categories';
import api from '../../lib/api';
import { useAuth } from '../../app/auth';
import DeveloperOnboardingModal from './DeveloperOnboardingModal';
import { getPluginUrl } from '../../lib/url';
import { Select } from '../../components/Select';
import '../../styles/studio.css';
import { useDialog } from '../../hooks/useDialog';

const PluginsPage = () => {
    const { t, i18n } = useTranslation();
    const { user, refreshUser } = useAuth();
    const { timeSeries } = useAnalytics();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchTerm, setSearchTerm] = useState('');
    const [filterType, setFilterType] = useState<string>('all');
    const [incomingTransfers, setIncomingTransfers] = useState<any[]>([]);
    const [transferLoadingId, setTransferLoadingId] = useState<number | null>(null);

    const [teamInvites, setTeamInvites] = useState<any[]>([]);
    const [teamInviteLoadingId, setTeamInviteLoadingId] = useState<number | null>(null);
    const [studioTransfers, setStudioTransfers] = useState<any[]>([]);
    const [studioTransferLoadingId, setStudioTransferLoadingId] = useState<number | null>(null);
    const [memberships, setMemberships] = useState<any[]>([]);
    const [accountId, setAccountId] = useState<string>('');

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newPluginName, setNewPluginName] = useState('');
    const [newPluginCategory, setNewPluginCategory] = useState('Utilities');
    const [newPluginType, setNewPluginType] = useState<'free' | 'paid'>('free');
    const [creatingPlugin, setCreatingPlugin] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    useEffect(() => {
        if (searchParams.get('create') === 'true') {
            setIsCreateModalOpen(true);
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        fetchIncomingTransfers();
        fetchTeamInvites();
        fetchMemberships();
        fetchStudioTransfers();
    }, []);

    const fetchStudioTransfers = async () => {
        try {
            const res = await api.get('/team/transfers');
            setStudioTransfers(Array.isArray(res.data) ? res.data : []);
        } catch {
            setStudioTransfers([]);
        }
    };

    const handleStudioTransfer = async (transferId: number, action: 'accept' | 'decline') => {
        setStudioTransferLoadingId(transferId);
        try {
            await api.post(`/team/transfers/${transferId}/${action}`);
            if (action === 'accept') {
                await refreshUser();
                window.location.reload();
                return;
            }
            setStudioTransfers(prev => prev.filter(i => i.id !== transferId));
        } catch (err: any) {
            alert(err.response?.data?.error || t('studio.team.transfer_decline_failed'));
        } finally {
            setStudioTransferLoadingId(null);
        }
    };

    const fetchTeamInvites = async () => {
        try {
            const res = await api.get('/team/invitations');
            setTeamInvites(Array.isArray(res.data) ? res.data : []);
        } catch {
            setTeamInvites([]);
        }
    };

    const fetchMemberships = async () => {
        try {
            const res = await api.get('/team/memberships');
            setMemberships(res.data?.memberships ?? []);
        } catch {
            setMemberships([]);
        }
    };

    const handleTeamInvite = async (inviteId: number, action: 'accept' | 'decline') => {
        setTeamInviteLoadingId(inviteId);
        try {
            await api.post(`/team/invitations/${inviteId}/${action}`);
            if (action === 'accept') {
                await refreshUser();
                window.location.reload();
                return;
            }
            setTeamInvites(prev => prev.filter(i => i.id !== inviteId));
        } catch (err: any) {
            alert(err.response?.data?.error || t('studio.team.invite_action_failed'));
        } finally {
            setTeamInviteLoadingId(null);
        }
    };

    const fetchIncomingTransfers = async () => {
        try {
            const res = await api.get('/user/transfers/incoming');
            setIncomingTransfers(Array.isArray(res.data) ? res.data : []);
        } catch {
            setIncomingTransfers([]);
        }
    };

    const handleAcceptTransfer = async (transferId: number) => {
        setTransferLoadingId(transferId);
        try {
            await api.post(`/user/transfers/${transferId}/accept`);
            await fetchIncomingTransfers();
            window.location.reload();
        } catch (err: any) {
            alert(err.response?.data?.error || t('studioUi.accept_transfer_failed'));
        } finally {
            setTransferLoadingId(null);
        }
    };

    const handleRejectTransfer = async (transferId: number) => {
        if (!window.confirm(t('studio.plugins.confirm_decline_transfer'))) return;
        setTransferLoadingId(transferId);
        try {
            await api.post(`/user/transfers/${transferId}/reject`);
            setIncomingTransfers(prev => prev.filter(t => t.id !== transferId));
        } catch (err: any) {
            alert(err.response?.data?.error || t('studio.team.transfer_decline_failed'));
        } finally {
            setTransferLoadingId(null);
        }
    };

    const handleCreateDraft = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newPluginName.trim();
        if (!trimmed) return;
        setCreatingPlugin(true);
        setCreateError(null);
        try {
            const res = await api.post('/plugins/draft', {
                name: trimmed,
                category: newPluginCategory,
                type: newPluginType,
                ...(accountId ? { accountId: Number(accountId) } : {}),
            });
            setIsCreateModalOpen(false);
            setNewPluginName('');
            navigate(`/dashboard/manage-plugin/${res.data.id}`);
        } catch (err: any) {
            setCreateError(err.response?.data?.error || err.response?.data?.message || t('studioUi.create_draft_failed'));
        } finally {
            setCreatingPlugin(false);
        }
    };

    const creatableAccounts = memberships.filter((m: any) => m.permissions?.includes('create_plugin'));

    const plugins = useMemo(() => {
        return Object.values(timeSeries.reduce((acc, curr) => {
            const id = curr.plugin_id || curr.id; 
            if (!acc[id]) {
                acc[id] = { 
                    id: id, 
                    name: curr.name,
                    version: curr.version,
                    pluginType: curr.pluginType || curr.type,
                    category: curr.category,
                    previewPath: curr.previewPath || curr.preview_path,
                    priceCents: curr.priceCents || curr.price_cents || 0,
                    isEarlyAccess: curr.isEarlyAccess || curr.is_early_access || false,
                    status: curr.status || 'published',
                    downloads: 0, 
                    earnings: 0,
                    views: 0,
                    avgRating: curr.avgRating || 0,
                    created_at: curr.createdAt || curr.created_at,
                    updated_at: curr.updatedAt || curr.updated_at
                };
            }
            acc[id].downloads += (curr.downloads || 0);
            acc[id].earnings += (curr.earnings || 0);
            acc[id].views += (curr.views || 0);
            if (curr.avgRating > 0) acc[id].avgRating = curr.avgRating;
            return acc;
        }, {} as Record<string, any>));
    }, [timeSeries]);

    const hasPaidPlugins = useMemo(() => {
        return plugins.some((p: any) => 
            (p.pluginType && p.pluginType.toLowerCase() === 'paid') ||
            (p.priceCents && p.priceCents > 0) ||
            (p.earnings && p.earnings > 0)
        );
    }, [plugins]);

    const filteredPlugins = useMemo(() => {
        const term = searchTerm.trim().toLocaleLowerCase(i18n.language);
        return plugins.filter((p: any) => {
            const matchesSearch = !term ||
                p.name?.toLocaleLowerCase(i18n.language).includes(term) ||
                p.category?.toLocaleLowerCase(i18n.language).includes(term) ||
                categoryLabel(p.category).toLocaleLowerCase(i18n.language).includes(term) ||
                String(p.id).includes(term);

            const type = (p.pluginType || 'free').toLowerCase();
            const matchesType = filterType === 'all' ||
                (filterType === 'paid' && type === 'paid') ||
                (filterType === 'free' && type === 'free') ||
                (filterType === 'early_access' && p.isEarlyAccess);

            return matchesSearch && matchesType;
        });
    }, [plugins, searchTerm, filterType, i18n.language]);

    const priceFormat = new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'EUR' });
    const formatDate = (dateStr: string) => {
        if (!dateStr || typeof dateStr !== 'string') return '—';
        const normalized = dateStr.toLowerCase().trim();
        if (normalized === 'none' || normalized === 'null' || normalized === 'undefined') return '—';
        
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return '—';
        return date.toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' });
    };

    const createDialog = useDialog<HTMLDivElement>(isCreateModalOpen, () => setIsCreateModalOpen(false));

    if (!user?.is_developer && !(user?.plugin_count > 0) && teamInvites.length === 0 && memberships.length === 0) {
        return (
            <div className="page page-wide st-page st-plugins-onboard">
                <SEO title={t('nav.plugins')} />
                <DeveloperOnboardingModal
                    embedded={true}
                    onSuccess={() => refreshUser?.()}
                />
            </div>
        );
    }

    const filters: [string, string][] = [
        ['all', t('studio.plugins.filter_all', { count: plugins.length })],
        ...(hasPaidPlugins ? [['paid', t('studio.plugins.filter_paid')] as [string, string]] : []),
        ['free', t('studio.plugins.filter_free')],
        ['early_access', t('studio.plugins.filter_early_access')],
    ];

    return (
        <div className="page page-wide st-page">
            <SEO title={t('nav.plugins')} />
            <header className="st-head">
                <div className="st-head-text">
                    <h1 className="display-2">{t('developer.dashboard.plugins')} <span className="mark num">{plugins.length}</span></h1>
                </div>
                <div className="st-head-actions">
                    <button className="button button-primary" onClick={() => setIsCreateModalOpen(true)}>
                        <Plus />
                        {t('developer.dashboard.add_plugin')}
                    </button>
                </div>
            </header>

            {incomingTransfers.length > 0 && (
                <div className="stack">
                    {incomingTransfers.map((req: any) => (
                        <div key={req.id} className="notice notice-pumpkin">
                            <span className="avatar st-plugins-avatar">
                                {req.preview_url ? <img src={req.preview_url} alt="" /> : req.plugin_name?.charAt(0).toUpperCase()}
                            </span>
                            <div className="notice-text stack st-plugins-transfer">
                                <span className="row">
                                    <strong>{req.plugin_name}</strong>
                                    {req.plugin_category && <span className="tag tag-fg">{categoryLabel(req.plugin_category)}</span>}
                                </span>
                                <span className="small">{t('studio.plugins.transfer_from', { sender: req.sender_name })}</span>
                            </div>
                            <div className="row">
                                <button
                                    className="button button-danger button-sm"
                                    disabled={transferLoadingId === req.id}
                                    onClick={() => handleRejectTransfer(req.id)}
                                >
                                    <X />
                                    {t('studio.plugins.decline')}
                                </button>
                                <button
                                    className="button button-primary button-sm"
                                    disabled={transferLoadingId === req.id}
                                    onClick={() => handleAcceptTransfer(req.id)}
                                >
                                    <CheckCircle />
                                    {transferLoadingId === req.id ? t('studio.plugins.accepting') : t('studio.plugins.accept_transfer')}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {studioTransfers.length > 0 && (
                <div className="stack">
                    {studioTransfers.map((transfer: any) => (
                        <div key={transfer.id} className="notice notice-pumpkin">
                            <span className="avatar st-plugins-avatar">
                                {(transfer.display_name || transfer.owner_username)?.charAt(0).toUpperCase()}
                            </span>
                            <div className="notice-text stack st-plugins-transfer">
                                <span className="small">
                                    {t('studio.team.transfer_incoming', {
                                        sender: transfer.owner_username,
                                        studio: transfer.display_name,
                                        count: transfer.plugin_count,
                                    })}
                                </span>
                            </div>
                            <div className="row">
                                <button
                                    className="button button-danger button-sm"
                                    disabled={studioTransferLoadingId === transfer.id}
                                    onClick={() => handleStudioTransfer(transfer.id, 'decline')}
                                >
                                    <X />
                                    {t('studio.plugins.decline')}
                                </button>
                                <button
                                    className="button button-primary button-sm"
                                    disabled={studioTransferLoadingId === transfer.id}
                                    onClick={() => handleStudioTransfer(transfer.id, 'accept')}
                                >
                                    <CheckCircle />
                                    {t('studio.team.transfer_accept')}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {teamInvites.length > 0 && (
                <div className="stack">
                    {teamInvites.map((invite: any) => (
                        <div key={invite.id} className="notice notice-pumpkin">
                            <span className="avatar st-plugins-avatar">
                                {(invite.display_name || invite.owner_username)?.charAt(0).toUpperCase()}
                            </span>
                            <div className="notice-text stack st-plugins-transfer">
                                <span className="row">
                                    <strong>{invite.display_name || invite.owner_username}</strong>
                                    <span className="tag tag-fg">{(t as unknown as (key: string) => string)(`studio.team.role_${invite.role}`)}</span>
                                </span>
                                <span className="small">
                                    {t('studio.team.invite_from', { sender: invite.invited_by || invite.owner_username })}
                                </span>
                            </div>
                            <div className="row">
                                <button
                                    className="button button-danger button-sm"
                                    disabled={teamInviteLoadingId === invite.id}
                                    onClick={() => handleTeamInvite(invite.id, 'decline')}
                                >
                                    <X />
                                    {t('studio.plugins.decline')}
                                </button>
                                <button
                                    className="button button-primary button-sm"
                                    disabled={teamInviteLoadingId === invite.id}
                                    onClick={() => handleTeamInvite(invite.id, 'accept')}
                                >
                                    <CheckCircle />
                                    {t('studio.team.accept_invite')}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="row">
                <label className="search st-plugins-search">
                    <Search />
                    <input
                        type="text"
                        className="input"
                        placeholder={t('studio.plugins.search_placeholder')}
                        aria-label={t('studio.plugins.search_placeholder')}
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                    />
                </label>
                <span className="spacer" />
                <div className="segmented" role="group" aria-label={t('studio.plugins.search_placeholder')}>
                    {filters.map(([key, label]) => (
                        <button key={key} type="button" aria-pressed={filterType === key} onClick={() => setFilterType(key)}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {filteredPlugins.length === 0 ? (
                <div className="blank">
                    <Package size={36} className="pumpkin" />
                    <span className="h2">{searchTerm ? t('studio.plugins.empty_filtered_title') : t('studio.plugins.empty_title')}</span>
                    <p className="small">
                        {searchTerm ? t('studio.plugins.empty_filtered_desc') : t('studio.plugins.empty_desc')}
                    </p>
                </div>
            ) : (
                <div className="scroll-x">
                    <table className="ledger st-plugins-table">
                        <thead>
                            <tr>
                                <th>{t('studio.plugins.col_plugin')}</th>
                                <th>{t('studio.plugins.col_visibility')}</th>
                                <th className="end">{t('developer.dashboard.total_downloads')}</th>
                                {hasPaidPlugins && <th className="end">{t('developer.dashboard.total_revenue')}</th>}
                                <th>{t('studio.plugins.col_date')}</th>
                                <th className="end">{t('studio.plugins.col_actions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPlugins.map((p: any) => {
                                const pluginType = (p.pluginType || 'free').toLowerCase();
                                const isPaid = pluginType === 'paid' || (p.priceCents && p.priceCents > 0);
                                const priceFormatted = isPaid ? priceFormat.format((p.priceCents || 0) / 100) : t('studio.plugins.filter_free');
                                const initial = (p.name || '?').charAt(0).toUpperCase();
                                const isPublished = p.status === 'published';
                                const isUnderReview = p.status === 'under_review';
                                const isRejected = p.status === 'rejected';
                                const statusLabel = isPublished
                                    ? t('developer.dashboard.status_published', 'Published')
                                    : isUnderReview
                                    ? t('developer.dashboard.status_under_review', 'Pending Review')
                                    : isRejected
                                    ? t('guidelines.changes_requested', 'Changes Requested')
                                    : t('developer.dashboard.status_draft', 'Offline (Draft)');

                                return (
                                    <tr key={p.id}>
                                        <td>
                                            <div className="st-plugins-cell">
                                                <button
                                                    type="button"
                                                    className="st-plugins-thumb"
                                                    onClick={() => navigate(`/dashboard/manage-plugin/${p.id}`)}
                                                    title={t('developer.dashboard.manage_plugin')}
                                                >
                                                    {p.previewPath ? (
                                                        <img src={p.previewPath} alt={p.name} loading="lazy" />
                                                    ) : (
                                                        <span className="avatar">{initial}</span>
                                                    )}
                                                </button>
                                                <div className="st-plugins-info">
                                                    <button
                                                        type="button"
                                                        className="st-plugins-name"
                                                        onClick={() => navigate(`/dashboard/manage-plugin/${p.id}`)}
                                                        title={p.name}
                                                    >
                                                        {p.name}
                                                    </button>
                                                    <div className="row st-plugins-tags">
                                                        <span className="tag mono st-case">{p.version ? `v${p.version}` : `ID: ${p.id}`}</span>
                                                        {p.category && <span className="tag tag-fg">{categoryLabel(p.category)}</span>}
                                                        {p.isEarlyAccess && <span className="tag tag-warning">{t('studio.plugins.filter_early_access')}</span>}
                                                    </div>
                                                    <div className="row st-plugins-quick">
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/dashboard/manage-plugin/${p.id}`)}
                                                            title={t('studio.plugins.quick_edit')}
                                                        >
                                                            <Settings />{t('studio.plugins.quick_edit')}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(getPluginUrl(p))}
                                                            title={t('studio.plugins.quick_store')}
                                                        >
                                                            <ExternalLink />{t('studio.plugins.quick_store')}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/dashboard/manage-plugin/${p.id}?tab=analytics`)}
                                                            title={t('studio.plugins.quick_analytics')}
                                                        >
                                                            <BarChart2 />{t('studio.plugins.quick_analytics')}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        <td data-label={t('studio.plugins.col_visibility')}>
                                            <div className="stack st-plugins-vis">
                                                <span className="status">
                                                    {isPublished ? <span className="mark-box mark-box-success"><Check /></span> : <span className="dot" />}
                                                    {statusLabel}
                                                </span>
                                                <span className={`tag ${isPaid ? 'tag-pumpkin' : 'tag-success'}`}>{isPaid ? priceFormatted : t('studio.plugins.filter_free')}</span>
                                            </div>
                                        </td>

                                        <td className="end num" data-label={t('developer.dashboard.total_downloads')}>{p.downloads.toLocaleString(i18n.language)}</td>

                                        {hasPaidPlugins && (
                                            <td className={`end num ${p.earnings > 0 ? 'st-pos' : 'muted'}`} data-label={t('developer.dashboard.total_revenue')}>
                                                {isPaid || p.earnings > 0 ? (
                                                    p.earnings > 0 ? `+${priceFormat.format(p.earnings)}` : priceFormat.format(0)
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                        )}

                                        <td data-label={t('studio.plugins.col_date')}>
                                            <strong>{formatDate(p.created_at)}</strong>
                                            <span className="ledger-sub">{t('studio.plugins.uploaded')}</span>
                                        </td>

                                        <td className="end st-plugins-actions-cell">
                                            <div className="row st-plugins-actions">
                                                <button
                                                    className="button button-flat button-sm button-icon"
                                                    onClick={() => navigate(getPluginUrl(p))}
                                                    title={t('studio.plugins.view_in_store')}
                                                    aria-label={t('studio.plugins.view_in_store')}
                                                >
                                                    <ExternalLink />
                                                </button>
                                                <button
                                                    className="button button-sm"
                                                    onClick={() => navigate(`/dashboard/manage-plugin/${p.id}`)}
                                                >
                                                    <Settings />
                                                    {t('developer.dashboard.manage_plugin')}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {isCreateModalOpen && (
                <div className="overlay" onClick={() => setIsCreateModalOpen(false)}>
                    <div ref={createDialog} tabIndex={-1} className="sheet st-sheet" role="dialog" aria-modal="true" aria-labelledby="createPluginTitle" onClick={e => e.stopPropagation()}>
                        <form onSubmit={handleCreateDraft}>
                            <div className="sheet-head">
                                <div className="stack st-sheet-title">
                                    <h2 className="h1" id="createPluginTitle">{t('developer.dashboard.create_plugin_title', 'Create New Plugin')}</h2>
                                </div>
                                <button type="button" className="button button-ghost button-icon" onClick={() => setIsCreateModalOpen(false)} aria-label={t('common.close', 'Close')}>
                                    <X />
                                </button>
                            </div>

                            <div className="sheet-body">
                                <p className="small">{t('developer.dashboard.create_plugin_desc', 'Set up your plugin draft. You can configure your store listing, upload builds, and test offline before publishing.')}</p>

                                {createError && (
                                    <span className="field-error"><AlertTriangle size={14} />{createError}</span>
                                )}

                                {creatableAccounts.length > 0 && (
                                    <div className="field">
                                        <span className="field-label" id="newPluginAccount">{t('studio.team.create_under')}</span>
                                        <Select
                                            options={[
                                                { value: '', label: t('studio.team.my_account') },
                                                ...creatableAccounts.map((m: any) => ({
                                                    value: String(m.owner_id),
                                                    label: m.display_name || m.owner_username,
                                                })),
                                            ]}
                                            value={accountId}
                                            onChange={setAccountId}
                                            aria-labelledby="newPluginAccount"
                                        />
                                    </div>
                                )}

                                <label className="field">
                                    <span className="field-label">{t('studio.plugins.plugin_name_label')}</span>
                                    <span className="control">
                                        <input
                                            id="newPluginName"
                                            type="text"
                                            className="input"
                                            placeholder={t('studio.plugins.plugin_name_placeholder')}
                                            value={newPluginName}
                                            onChange={e => setNewPluginName(e.target.value)}
                                            maxLength={64}
                                            required
                                            autoFocus
                                        />
                                    </span>
                                </label>

                                <div className="field">
                                    <span className="field-label" id="newPluginCategory">{t('studio.plugins.category_label')}</span>
                                    <Select
                                        options={categoryOptions()}
                                        value={newPluginCategory}
                                        onChange={setNewPluginCategory}
                                        aria-labelledby="newPluginCategory"
                                    />
                                </div>

                                <div className="field">
                                    <span className="field-label">{t('studio.plugins.distribution_type')}</span>
                                    <div className="st-pick">
                                        <button type="button" className="st-option" aria-pressed={newPluginType === 'free'} onClick={() => setNewPluginType('free')}>
                                            <strong>{t('studio.plugins.free_plugin_title')}</strong>
                                            <span className="small">{t('studio.plugins.free_plugin_desc')}</span>
                                        </button>
                                        <button type="button" className="st-option" aria-pressed={newPluginType === 'paid'} onClick={() => setNewPluginType('paid')}>
                                            <strong>{t('studio.plugins.paid_plugin_title')}</strong>
                                            <span className="small">{t('studio.plugins.paid_plugin_desc')}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="sheet-foot">
                                <button
                                    type="button"
                                    className="button button-ghost"
                                    onClick={() => setIsCreateModalOpen(false)}
                                >
                                    {t('common.cancel', 'Cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="button button-primary"
                                    disabled={!newPluginName.trim() || creatingPlugin}
                                    aria-busy={creatingPlugin}
                                >
                                    {creatingPlugin ? t('studio.plugins.creating_draft') : t('developer.dashboard.btn_create_draft', 'Create Draft & Manage →')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PluginsPage;