import SEO from '../../components/SEO';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus, X, LogOut, AlertTriangle } from 'lucide-react';
import api from '../../lib/api';
import { useStudioMessage } from './useStudioMessage';
import type { TeamMembership } from './teamTypes';
import { apiErrorStatus } from '../../lib/errors';
import { useAuth } from '../../app/useAuth';
import { Select } from '../../components/Select';
import { useDialog } from '../../hooks/useDialog';
import '../../styles/studio.css';

type Member = {
    user_id: number;
    username: string;
    role: string;
    plugin_ids: number[] | null;
    joined_at: string;
};

type Invite = {
    id: number;
    username: string;
    role: string;
    plugin_ids: number[] | null;
    created_at: string;
};

type TeamData = {
    transfer: { recipient_id: number; username: string } | null;
    owner: { id: number; username: string; display_name: string };
    my_role: string;
    permissions: string[];
    can_manage: boolean;
    max_members: number;
    members: Member[];
    invites: Invite[];
    plugins: { id: number; name: string }[];
};

type RoleInfo = { role: string; permissions: string[] };

const PERMISSION_ORDER = [
    'view_analytics',
    'view_earnings',
    'view_crashes',
    'manage_crashes',
    'edit_listing',
    'publish_releases',
    'manage_pricing',
    'manage_licenses',
    'manage_coupons',
    'respond_reviews',
    'create_plugin',
    'manage_team',
];

const TeamPage = () => {
    const { t, i18n } = useTranslation();
    const dynamicT = t as unknown as (key: string) => string;
    const { user, refreshUser } = useAuth();
    const navigate = useNavigate();
    const params = useParams<{ ownerId?: string }>();
    const ownerId = params.ownerId ? Number(params.ownerId) : user?.id;

    const [team, setTeam] = useState<TeamData | null>(null);
    const [roles, setRoles] = useState<RoleInfo[]>([]);
    const [memberships, setMemberships] = useState<TeamMembership[]>([]);
    // `undefined` is a valid ownerId (user not loaded yet), so `null` marks "nothing loaded".
    const [loadedOwnerId, setLoadedOwnerId] = useState<number | undefined | null>(null);
    const loading = loadedOwnerId !== ownerId;
    const [error, setError] = useStudioMessage(t);
    const [busyId, setBusyId] = useState<number | null>(null);

    const [inviteOpen, setInviteOpen] = useState(false);
    const [identifier, setIdentifier] = useState('');
    const [inviteRole, setInviteRole] = useState('developer');
    const [scopeAll, setScopeAll] = useState(true);
    const [scopeIds, setScopeIds] = useState<number[]>([]);
    const [inviting, setInviting] = useState(false);
    const [inviteError, setInviteError] = useStudioMessage(t);

    const [editing, setEditing] = useState<Member | null>(null);
    const [editRole, setEditRole] = useState('developer');
    const [editAll, setEditAll] = useState(true);
    const [editIds, setEditIds] = useState<number[]>([]);
    const [saving, setSaving] = useState(false);
    const [editError, setEditError] = useStudioMessage(t);

    const refreshRef = useRef(refreshUser);
    // Only the most recent load may update state, so out-of-order responses are ignored.
    const requestSeq = useRef(0);
    useEffect(() => {
        refreshRef.current = refreshUser;
    }, [refreshUser]);

    const [transferTo, setTransferTo] = useState('');
    const [keepAccess, setKeepAccess] = useState(true);
    const [transferBusy, setTransferBusy] = useState(false);

    const closeInvite = () => setInviteOpen(false);
    const closeEdit = () => setEditing(null);
    const inviteDialog = useDialog<HTMLDivElement>(inviteOpen, closeInvite);
    const editDialog = useDialog<HTMLDivElement>(!!editing, closeEdit);

    const load = useCallback(async () => {
        if (!ownerId) return;
        const seq = ++requestSeq.current;
        await Promise.all([
            api.get<TeamData>(`/team/accounts/${ownerId}`),
            api.get<{ memberships?: TeamMembership[]; roles?: RoleInfo[] } | null>('/team/memberships'),
        ])
            .then(([teamRes, membershipRes]) => {
                if (seq !== requestSeq.current) return;
                setTeam(teamRes.data);
                setMemberships(membershipRes.data?.memberships ?? []);
                setRoles(membershipRes.data?.roles ?? []);
                setError(null);
            })
            .catch((err: unknown) => {
                if (seq !== requestSeq.current) return;
                setTeam(null);
                setError('studio.team.load_failed');
                if (apiErrorStatus(err) === 403) {
                    refreshRef.current();
                    navigate('/dashboard/team', { replace: true });
                }
            })
            .finally(() => {
                if (seq !== requestSeq.current) return;
                setLoadedOwnerId(ownerId);
            });
    }, [ownerId, navigate, setError]);

    useEffect(() => {
        load();
    }, [load]);

    const roleLabel = (role: string) => dynamicT(`studio.team.role_${role}`);
    const roleOptions = (limit?: boolean) =>
        roles
            .filter(r => !(limit && team?.my_role === 'admin' && r.role === 'admin'))
            .map(r => ({ value: r.role, label: roleLabel(r.role) }));

    const canModify = (member: Member) =>
        !!team?.can_manage && (team.my_role === 'owner' || member.role !== 'admin');

    const scopeLabel = (ids: number[] | null) => {
        if (!ids) return t('studio.team.all_plugins');
        const names = ids
            .map(id => team?.plugins.find(p => p.id === id)?.name)
            .filter(Boolean);
        return names.length ? names.join(', ') : t('studio.team.n_plugins', { count: ids.length });
    };

    const toggle = (ids: number[], id: number) =>
        ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];

    const openInvite = () => {
        setIdentifier('');
        setInviteRole('developer');
        setScopeAll(true);
        setScopeIds([]);
        setInviteError(null);
        setInviteOpen(true);
    };

    const submitInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!identifier.trim()) return;
        setInviting(true);
        setInviteError(null);
        try {
            await api.post(`/team/accounts/${ownerId}/invitations`, {
                identifier: identifier.trim(),
                role: inviteRole,
                plugin_ids: scopeAll ? null : scopeIds,
            });
            setInviteOpen(false);
            await load();
        } catch {
            setInviteError('studio.team.invite_failed');
        } finally {
            setInviting(false);
        }
    };

    const cancelInvite = async (invite: Invite) => {
        setBusyId(invite.id);
        try {
            await api.delete(`/team/accounts/${ownerId}/invitations/${invite.id}`);
            await load();
        } catch {
            alert(t('studio.team.action_failed'));
        } finally {
            setBusyId(null);
        }
    };

    const openEdit = (member: Member) => {
        setEditing(member);
        setEditRole(member.role);
        setEditAll(!member.plugin_ids);
        setEditIds(member.plugin_ids ?? []);
        setEditError(null);
    };

    const submitEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        setSaving(true);
        setEditError(null);
        try {
            await api.put(`/team/accounts/${ownerId}/members/${editing.user_id}`, {
                role: editRole,
                plugin_ids: editAll ? null : editIds,
            });
            setEditing(null);
            await load();
        } catch {
            setEditError('studio.team.action_failed');
        } finally {
            setSaving(false);
        }
    };

    const startTransfer = async () => {
        const target = team?.members.find(m => String(m.user_id) === transferTo);
        if (!target) return;
        if (!window.confirm(t('studio.team.transfer_confirm', { user: target.username }))) return;
        setTransferBusy(true);
        try {
            await api.post(`/team/accounts/${ownerId}/transfer`, {
                recipient_id: target.user_id,
                keep_access: keepAccess,
            });
            await load();
        } catch {
            alert(t('studio.team.transfer_failed'));
        } finally {
            setTransferBusy(false);
        }
    };

    const cancelTransfer = async () => {
        setTransferBusy(true);
        try {
            await api.delete(`/team/accounts/${ownerId}/transfer`);
            await load();
        } catch {
            alert(t('studio.team.action_failed'));
        } finally {
            setTransferBusy(false);
        }
    };

    const removeMember = async (member: Member) => {
        const isSelf = member.user_id === user?.id;
        const message = isSelf
            ? t('studio.team.confirm_leave')
            : t('studio.team.confirm_remove', { name: member.username });
        if (!window.confirm(message)) return;
        setBusyId(member.user_id);
        try {
            await api.delete(`/team/accounts/${ownerId}/members/${member.user_id}`);
            if (isSelf) {
                navigate('/dashboard/team', { replace: true });
                window.location.reload();
                return;
            }
            await load();
        } catch {
            alert(t('studio.team.action_failed'));
        } finally {
            setBusyId(null);
        }
    };

    if (loading) {
        return (
            <div className="page-loader">
                <span className="status"><span className="loading" />{t('studio.team.loading')}</span>
            </div>
        );
    }

    const accountTabs = [
        { id: user?.id as number, label: t('studio.team.my_team') },
        ...memberships.map((m) => ({ id: m.owner_id, label: m.display_name || m.owner_username })),
    ];

    const scopePicker = (
        all: boolean,
        setAll: (v: boolean) => void,
        ids: number[],
        setIds: (v: number[]) => void
    ) => (
        <div className="field">
            <span className="field-label">{t('studio.team.scope')}</span>
            <div className="st-pick">
                <button type="button" className="st-option" aria-pressed={all} onClick={() => setAll(true)}>
                    <strong>{t('studio.team.all_plugins')}</strong>
                </button>
                <button type="button" className="st-option" aria-pressed={!all} onClick={() => setAll(false)}>
                    <strong>{t('studio.team.selected_plugins')}</strong>
                </button>
            </div>
            {!all && (
                <div className="stack">
                    {team?.plugins.length === 0 && <span className="small">{t('studio.team.no_plugins')}</span>}
                    {team?.plugins.map(p => (
                        <label key={p.id} className="row">
                            <input
                                type="checkbox"
                                checked={ids.includes(p.id)}
                                onChange={() => setIds(toggle(ids, p.id))}
                            />
                            <span>{p.name}</span>
                        </label>
                    ))}
                </div>
            )}
        </div>
    );

    const rolePermissions = (role: string) => roles.find(r => r.role === role)?.permissions ?? [];

    return (
        <div className="page page-wide st-page">
            <SEO title={t('nav.team')} />
            <header className="st-head">
                <div className="st-head-text">
                    <span className="sticker sticker-success">{t('studio.team.badge')}</span>
                    <h1 className="display-2">
                        {t('studio.team.title')}
                        {team && <> <span className="mark">{team.owner.display_name}</span></>}
                    </h1>
                    <p className="lede">{t('studio.team.subtitle')}</p>
                </div>
                {team?.can_manage && (
                    <button
                        className="button button-primary"
                        onClick={openInvite}
                        disabled={team.members.length + team.invites.length >= team.max_members}
                    >
                        <UserPlus />
                        {t('studio.team.invite')}
                    </button>
                )}
            </header>

            {accountTabs.length > 1 && (
                <div className="segmented" role="group" aria-label={t('studio.team.switch_account')}>
                    {accountTabs.map(tab => (
                        <button
                            key={tab.id}
                            aria-pressed={tab.id === ownerId}
                            onClick={() => navigate(tab.id === user?.id ? '/dashboard/team' : `/dashboard/team/${tab.id}`)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            )}

            {error && (
                <span className="field-error"><AlertTriangle size={14} />{error}</span>
            )}

            {team && (
                <>
                    <div className="stats">
                        <div className="stat">
                            <span className="label">{t('studio.team.your_role')}</span>
                            <span className="stat-value">{roleLabel(team.my_role)}</span>
                        </div>
                        <div className="stat">
                            <span className="label">{t('studio.team.members')}</span>
                            <span className="stat-value num">{team.members.length + 1}</span>
                        </div>
                        <div className="stat">
                            <span className="label">{t('studio.team.pending')}</span>
                            <span className="stat-value num">{team.invites.length}</span>
                        </div>
                    </div>

                    <div className="scroll-x">
                        <table className="ledger">
                            <thead>
                                <tr>
                                    <th>{t('studio.team.col_member')}</th>
                                    <th>{t('studio.team.col_role')}</th>
                                    <th>{t('studio.team.col_access')}</th>
                                    <th className="end">{t('studio.plugins.col_actions')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td>
                                        <strong>{team.owner.display_name}</strong>
                                        <span className="small"> @{team.owner.username}</span>
                                    </td>
                                    <td><span className="tag tag-fg">{roleLabel('owner')}</span></td>
                                    <td>{t('studio.team.all_plugins')}</td>
                                    <td className="end" />
                                </tr>
                                {team.members.map(member => (
                                    <tr key={member.user_id}>
                                        <td>
                                            <strong>@{member.username}</strong>
                                            <span className="small"> {new Date(member.joined_at).toLocaleDateString(i18n.language)}</span>
                                        </td>
                                        <td><span className="tag tag-fg">{roleLabel(member.role)}</span></td>
                                        <td>{scopeLabel(member.plugin_ids)}</td>
                                        <td className="end">
                                            <span className="row">
                                                {canModify(member) && (
                                                    <button
                                                        className="button button-sm"
                                                        disabled={busyId === member.user_id}
                                                        onClick={() => openEdit(member)}
                                                    >
                                                        {t('studio.team.edit')}
                                                    </button>
                                                )}
                                                {member.user_id === user?.id ? (
                                                    <button
                                                        className="button button-danger button-sm"
                                                        disabled={busyId === member.user_id}
                                                        onClick={() => removeMember(member)}
                                                    >
                                                        <LogOut />
                                                        {t('studio.team.leave')}
                                                    </button>
                                                ) : canModify(member) && (
                                                    <button
                                                        className="button button-danger button-sm"
                                                        disabled={busyId === member.user_id}
                                                        onClick={() => removeMember(member)}
                                                    >
                                                        <X />
                                                        {t('studio.team.remove')}
                                                    </button>
                                                )}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {team.invites.length > 0 && (
                        <section className="stack">
                            <h2 className="h2">{t('studio.team.pending_invites')}</h2>
                            <div className="scroll-x">
                                <table className="ledger">
                                    <tbody>
                                        {team.invites.map(invite => (
                                            <tr key={invite.id}>
                                                <td><strong>@{invite.username}</strong></td>
                                                <td><span className="tag tag-fg">{roleLabel(invite.role)}</span></td>
                                                <td>{scopeLabel(invite.plugin_ids)}</td>
                                                <td className="end">
                                                    <button
                                                        className="button button-sm"
                                                        disabled={busyId === invite.id}
                                                        onClick={() => cancelInvite(invite)}
                                                    >
                                                        {t('studio.team.cancel_invite')}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    <section className="stack">
                        <h2 className="h2">{t('studio.team.roles_title')}</h2>
                        <p className="small">{t('studio.team.roles_desc')}</p>
                        <div className="scroll-x">
                            <table className="ledger">
                                <thead>
                                    <tr>
                                        <th>{t('studio.team.col_permission')}</th>
                                        {roles.map(r => <th key={r.role}>{roleLabel(r.role)}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {PERMISSION_ORDER.map(permission => (
                                        <tr key={permission}>
                                            <td>{dynamicT(`studio.team.perm_${permission}`)}</td>
                                            {roles.map(r => (
                                                <td key={r.role}>{rolePermissions(r.role).includes(permission) ? '✓' : '—'}</td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                    {team.my_role === 'owner' && (
                        <section className="stack">
                            <h2 className="h2">{t('studio.team.transfer_title')}</h2>
                            <p className="small">{t('studio.team.transfer_desc')}</p>
                            {team.transfer ? (
                                <div className="notice notice-pumpkin">
                                    <p className="notice-text">{t('studio.team.transfer_pending', { user: team.transfer.username })}</p>
                                    <button className="button button-sm" disabled={transferBusy} onClick={cancelTransfer}>
                                        {t('studio.team.transfer_cancel')}
                                    </button>
                                </div>
                            ) : team.members.some(m => m.role === 'admin') ? (
                                <div className="stack">
                                    <div className="field">
                                        <span className="field-label" id="transferRecipient">{t('studio.team.transfer_recipient')}</span>
                                        <Select
                                            options={team.members
                                                .filter(m => m.role === 'admin')
                                                .map(m => ({ value: String(m.user_id), label: `@${m.username}` }))}
                                            value={transferTo}
                                            onChange={setTransferTo}
                                            aria-labelledby="transferRecipient"
                                        />
                                    </div>
                                    <label className="row">
                                        <input type="checkbox" checked={keepAccess} onChange={e => setKeepAccess(e.target.checked)} />
                                        <span>{t('studio.team.transfer_keep_access')}</span>
                                    </label>
                                    <div>
                                        <button
                                            className="button button-danger"
                                            disabled={!transferTo || transferBusy}
                                            aria-busy={transferBusy}
                                            onClick={startTransfer}
                                        >
                                            {t('studio.team.transfer_start')}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <span className="small">{t('studio.team.transfer_no_admins')}</span>
                            )}
                        </section>
                    )}
                </>
            )}

            {inviteOpen && (
                <div className="overlay" onClick={closeInvite}>
                    <div ref={inviteDialog} tabIndex={-1} className="sheet st-sheet" role="dialog" aria-modal="true" aria-labelledby="inviteTitle" onClick={e => e.stopPropagation()}>
                        <form onSubmit={submitInvite}>
                            <div className="sheet-head">
                                <div className="stack st-sheet-title">
                                    <h2 className="h1" id="inviteTitle">{t('studio.team.invite_title')}</h2>
                                </div>
                                <button type="button" className="button button-ghost button-icon" onClick={closeInvite} aria-label={t('common.close')}>
                                    <X />
                                </button>
                            </div>
                            <div className="sheet-body">
                                {inviteError && <span className="field-error"><AlertTriangle size={14} />{inviteError}</span>}
                                <label className="field">
                                    <span className="field-label">{t('studio.team.identifier')}</span>
                                    <span className="control">
                                        <input
                                            type="text"
                                            className="input"
                                            placeholder={t('studio.team.identifier_placeholder')}
                                            value={identifier}
                                            onChange={e => setIdentifier(e.target.value)}
                                            required
                                            autoFocus
                                        />
                                    </span>
                                </label>
                                <div className="field">
                                    <span className="field-label" id="inviteRole">{t('studio.team.col_role')}</span>
                                    <Select
                                        options={roleOptions(true)}
                                        value={inviteRole}
                                        onChange={setInviteRole}
                                        aria-labelledby="inviteRole"
                                    />
                                    <span className="small">
                                        {rolePermissions(inviteRole).map(p => dynamicT(`studio.team.perm_${p}`)).join(' · ')}
                                    </span>
                                </div>
                                {scopePicker(scopeAll, setScopeAll, scopeIds, setScopeIds)}
                            </div>
                            <div className="sheet-foot">
                                <button type="button" className="button button-ghost" onClick={closeInvite}>
                                    {t('common.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="button button-primary"
                                    disabled={!identifier.trim() || inviting || (!scopeAll && scopeIds.length === 0)}
                                    aria-busy={inviting}
                                >
                                    {inviting ? t('studio.team.inviting') : t('studio.team.send_invite')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {editing && (
                <div className="overlay" onClick={closeEdit}>
                    <div ref={editDialog} tabIndex={-1} className="sheet st-sheet" role="dialog" aria-modal="true" aria-labelledby="editTitle" onClick={e => e.stopPropagation()}>
                        <form onSubmit={submitEdit}>
                            <div className="sheet-head">
                                <div className="stack st-sheet-title">
                                    <h2 className="h1" id="editTitle">{t('studio.team.edit_title', { name: editing.username })}</h2>
                                </div>
                                <button type="button" className="button button-ghost button-icon" onClick={closeEdit} aria-label={t('common.close')}>
                                    <X />
                                </button>
                            </div>
                            <div className="sheet-body">
                                {editError && <span className="field-error"><AlertTriangle size={14} />{editError}</span>}
                                <div className="field">
                                    <span className="field-label" id="editRole">{t('studio.team.col_role')}</span>
                                    <Select
                                        options={roleOptions(true)}
                                        value={editRole}
                                        onChange={setEditRole}
                                        aria-labelledby="editRole"
                                    />
                                    <span className="small">
                                        {rolePermissions(editRole).map(p => dynamicT(`studio.team.perm_${p}`)).join(' · ')}
                                    </span>
                                </div>
                                {scopePicker(editAll, setEditAll, editIds, setEditIds)}
                            </div>
                            <div className="sheet-foot">
                                <button type="button" className="button button-ghost" onClick={closeEdit}>
                                    {t('common.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="button button-primary"
                                    disabled={saving || (!editAll && editIds.length === 0)}
                                    aria-busy={saving}
                                >
                                    {saving ? t('studio.team.saving') : t('studio.team.save')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TeamPage;
