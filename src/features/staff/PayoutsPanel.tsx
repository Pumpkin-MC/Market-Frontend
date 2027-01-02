import React, { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isAxiosError } from 'axios';
import { AlertTriangle, Banknote, CheckCircle, FlaskConical, RefreshCw, Send, X } from 'lucide-react';
import api from '../../lib/api';

type PayoutStatus = 'pending' | 'awaiting_funding' | 'processing' | 'sent' | 'failed' | 'cancelled';

interface EligibleDeveloper {
    developerId: number;
    username: string;
    detailsMasked: string;
    country: string;
    currency: string;
    availableCents: number;
    needsReview: boolean;
}

interface AdminPayout {
    id: number;
    developerId: number;
    username: string | null;
    status: PayoutStatus;
    amountCents: number;
    targetCurrency: string;
    detailsMasked: string;
    providerRef: string | null;
    providerStatus: string | null;
    transferAttempted: boolean;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
    sentAt: string | null;
}

interface Overview {
    configured: boolean;
    sandbox: boolean;
    runInProgress: boolean;
    minCents: number;
    reviewCents: number;
    holdDays: number;
    eligible: EligibleDeveloper[];
    payouts: AdminPayout[];
}

type Notice = { kind: 'success' | 'error'; text: string };

const STATUS_TAG: Record<PayoutStatus, string> = {
    pending: 'tag',
    awaiting_funding: 'tag tag-warning',
    processing: 'tag tag-info',
    sent: 'tag tag-success',
    failed: 'tag tag-danger',
    cancelled: 'tag',
};

const errorText = (err: unknown, fallback: string) => {
    const detail = isAxiosError(err) ? err.response?.data?.error : undefined;
    return typeof detail === 'string' ? detail : fallback;
};

const PayoutsPanel: React.FC = () => {
    const { t, i18n } = useTranslation();
    const [overview, setOverview] = useState<Overview | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [confirm, setConfirm] = useState<
        | { kind: 'run_all' }
        | { kind: 'run_one'; developer: EligibleDeveloper }
        | { kind: 'cancel'; payout: AdminPayout }
        | null
    >(null);

    const money = useCallback(
        (cents: number) => new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'EUR' }).format(cents / 100),
        [i18n.language],
    );
    const dateFormat = useMemo(
        () => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
        [i18n.language],
    );

    const load = useCallback(
        () =>
            api.get<Overview>('/admin/payouts')
                .then(res => {
                    setOverview(res.data);
                    setLoadFailed(false);
                })
                .catch(() => {
                    setLoadFailed(true);
                }),
        [],
    );

    useEffect(() => { load(); }, [load]);

    // Transfers are drafted in the background after a run; poll until they settle.
    const unsettled = overview?.runInProgress || overview?.payouts.some(p => p.status === 'pending' && !p.lastError);
    useEffect(() => {
        if (!unsettled) return;
        const timer = window.setTimeout(load, 3000);
        return () => window.clearTimeout(timer);
    }, [unsettled, overview, load]);

    const act = async (key: string, request: () => Promise<unknown>, success?: string) => {
        setBusy(key);
        setNotice(null);
        try {
            await request();
            if (success) setNotice({ kind: 'success', text: success });
        } catch (err) {
            setNotice({ kind: 'error', text: errorText(err, t('staff.payouts.action_failed')) });
        } finally {
            setBusy(null);
            setConfirm(null);
            load();
        }
    };

    const run = (developerIds?: number[]) =>
        act('run', async () => {
            const res = await api.post<{ created: number; totalCents: number }>(
                '/admin/payouts/run',
                developerIds ? { developerIds } : {},
            );
            setNotice({
                kind: 'success',
                text: res.data.created > 0
                    ? t('staff.payouts.run_started', { count: res.data.created, total: money(res.data.totalCents) })
                    : t('staff.payouts.run_nothing'),
            });
        });

    const sync = (p: AdminPayout) => act(`sync:${p.id}`, () => api.post(`/admin/payouts/${p.id}/sync`));

    const cancel = (p: AdminPayout) =>
        act(
            `cancel:${p.id}`,
            () => api.post(`/admin/payouts/${p.id}/cancel`, { confirmNotInWise: p.transferAttempted }),
            t('staff.payouts.cancelled_notice'),
        );

    if (loadFailed && !overview) {
        return <p className="status"><AlertTriangle size={16} /> {t('staff.payouts.load_failed')}</p>;
    }
    if (!overview) {
        return <p className="small muted">{t('staff.payouts.loading')}</p>;
    }

    const autoEligible = overview.eligible.filter(d => !d.needsReview);
    const autoTotal = autoEligible.reduce((sum, d) => sum + d.availableCents, 0);
    const disabled = !overview.configured || overview.runInProgress || busy !== null;
    const statusLabel = (s: PayoutStatus) => t(`staff.payouts.status.${s}`);

    return (
        <div className="stack" style={{ '--gap': 'var(--s-5)' } as React.CSSProperties}>
            <section className="panel">
                <div className="panel-head">
                    <Banknote className="pumpkin" size={18} />
                    <h2 className="h3">{t('staff.payouts.title')}</h2>
                    <span className="tag tag-pumpkin">{t('staff.notifications.admin_only')}</span>
                    {overview.sandbox && (
                        <span className="tag tag-info"><FlaskConical size={12} /> {t('staff.payouts.sandbox')}</span>
                    )}
                </div>
                <div className="panel-body stack" style={{ '--gap': 'var(--s-4)' } as React.CSSProperties}>
                    <p className="muted" style={{ margin: 0 }}>
                        {t('staff.payouts.subtitle', {
                            min: money(overview.minCents),
                            review: money(overview.reviewCents),
                            days: overview.holdDays,
                        })}
                    </p>

                    {!overview.configured && (
                        <p className="status">
                            <span className="mark-box mark-box-warning"><AlertTriangle /></span>
                            {t('staff.payouts.not_configured')}
                        </p>
                    )}

                    {notice && (
                        <p className="status" role="status">
                            <span className={`mark-box ${notice.kind === 'success' ? 'mark-box-success' : 'mark-box-warning'}`}>
                                {notice.kind === 'success' ? <CheckCircle /> : <AlertTriangle />}
                            </span>
                            {notice.text}
                        </p>
                    )}

                    <p className="status small">
                        <span className="mark-box"><AlertTriangle /></span>
                        {t('staff.payouts.funding_note')}
                    </p>

                    <div className="row" style={{ flexWrap: 'wrap', gap: 'var(--s-3)' }}>
                        {confirm?.kind === 'run_all' ? (
                            <>
                                <button
                                    type="button"
                                    className="button button-primary"
                                    onClick={() => run()}
                                    disabled={disabled}
                                    aria-busy={busy === 'run'}
                                >
                                    <Send size={16} />
                                    {t('staff.payouts.confirm_run', { count: autoEligible.length, total: money(autoTotal) })}
                                </button>
                                <button type="button" className="button" onClick={() => setConfirm(null)}>
                                    {t('staff.payouts.back')}
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                className="button button-primary"
                                onClick={() => setConfirm({ kind: 'run_all' })}
                                disabled={disabled || autoEligible.length === 0}
                            >
                                <Send size={16} />
                                {t('staff.payouts.run_all', { count: autoEligible.length, total: money(autoTotal) })}
                            </button>
                        )}
                        <button type="button" className="button" onClick={load} disabled={busy !== null}>
                            <RefreshCw size={16} /> {t('staff.payouts.refresh')}
                        </button>
                        {overview.runInProgress && <span className="small muted">{t('staff.payouts.run_in_progress')}</span>}
                    </div>
                </div>
            </section>

            <section className="panel">
                <div className="panel-head">
                    <h2 className="h3">{t('staff.payouts.eligible_title', { count: overview.eligible.length })}</h2>
                </div>
                <div className="panel-body">
                    {overview.eligible.length === 0 ? (
                        <p className="small muted" style={{ margin: 0 }}>{t('staff.payouts.eligible_empty')}</p>
                    ) : (
                        <div className="scroll-x">
                            <table className="ledger">
                                <thead>
                                    <tr>
                                        <th>{t('staff.payouts.col_developer')}</th>
                                        <th>{t('staff.payouts.col_bank')}</th>
                                        <th className="end">{t('staff.payouts.col_amount')}</th>
                                        <th className="end">{t('staff.table.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {overview.eligible.map(d => (
                                        <tr key={d.developerId}>
                                            <td>
                                                {d.username}
                                                {d.needsReview && (
                                                    <span className="tag tag-warning" style={{ marginLeft: 8 }}>
                                                        {t('staff.payouts.needs_review')}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                {d.detailsMasked}
                                                <span className="ledger-sub">{d.country} · {d.currency}</span>
                                            </td>
                                            <td className="end">{money(d.availableCents)}</td>
                                            <td className="end">
                                                {confirm?.kind === 'run_one' && confirm.developer.developerId === d.developerId ? (
                                                    <div className="row" style={{ justifyContent: 'flex-end', gap: 'var(--s-2)' }}>
                                                        <button
                                                            type="button"
                                                            className="button button-sm button-primary"
                                                            onClick={() => run([d.developerId])}
                                                            disabled={disabled}
                                                            aria-busy={busy === 'run'}
                                                        >
                                                            {t('staff.payouts.confirm_pay', { total: money(d.availableCents) })}
                                                        </button>
                                                        <button type="button" className="button button-sm" onClick={() => setConfirm(null)}>
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="button button-sm"
                                                        onClick={() => setConfirm({ kind: 'run_one', developer: d })}
                                                        disabled={disabled}
                                                    >
                                                        {t('staff.payouts.pay')}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </section>

            <section className="panel">
                <div className="panel-head">
                    <h2 className="h3">{t('staff.payouts.history_title')}</h2>
                </div>
                <div className="panel-body">
                    {overview.payouts.length === 0 ? (
                        <p className="small muted" style={{ margin: 0 }}>{t('staff.payouts.history_empty')}</p>
                    ) : (
                        <div className="scroll-x">
                            <table className="ledger">
                                <thead>
                                    <tr>
                                        <th>{t('staff.payouts.col_created')}</th>
                                        <th>{t('staff.payouts.col_developer')}</th>
                                        <th>{t('staff.payouts.col_status')}</th>
                                        <th className="end">{t('staff.payouts.col_amount')}</th>
                                        <th className="end">{t('staff.table.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {overview.payouts.map(p => {
                                        const canSync = p.status !== 'failed' && p.status !== 'cancelled';
                                        const canCancel =
                                            (p.status === 'awaiting_funding' && !!p.providerRef) ||
                                            (p.status === 'pending' && !p.providerRef);
                                        const confirming = confirm?.kind === 'cancel' && confirm.payout.id === p.id;
                                        return (
                                            <Fragment key={p.id}>
                                                <tr>
                                                    <td>
                                                        {dateFormat.format(new Date(p.createdAt))}
                                                        <span className="ledger-sub mono">
                                                            #{p.id}{p.providerRef ? ` · Wise ${p.providerRef}` : ''}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {p.username ?? `#${p.developerId}`}
                                                        <span className="ledger-sub">{p.detailsMasked} · {p.targetCurrency}</span>
                                                    </td>
                                                    <td>
                                                        <span className={STATUS_TAG[p.status] ?? 'tag'}>{statusLabel(p.status)}</span>
                                                        {p.providerStatus && <span className="ledger-sub mono">{p.providerStatus}</span>}
                                                        {p.lastError && <span className="ledger-sub" style={{ color: 'var(--danger)' }}>{p.lastError}</span>}
                                                    </td>
                                                    <td className="end">{money(p.amountCents)}</td>
                                                    <td className="end">
                                                        <div className="row" style={{ justifyContent: 'flex-end', gap: 'var(--s-2)' }}>
                                                            {canSync && (
                                                                <button
                                                                    type="button"
                                                                    className="button button-sm"
                                                                    onClick={() => sync(p)}
                                                                    disabled={disabled}
                                                                    aria-busy={busy === `sync:${p.id}`}
                                                                    title={p.status === 'pending' && !p.providerRef ? t('staff.payouts.retry') : t('staff.payouts.sync')}
                                                                >
                                                                    <RefreshCw size={14} />
                                                                </button>
                                                            )}
                                                            {canCancel && !confirming && (
                                                                <button
                                                                    type="button"
                                                                    className="button button-sm"
                                                                    onClick={() => setConfirm({ kind: 'cancel', payout: p })}
                                                                    disabled={disabled}
                                                                >
                                                                    {t('staff.payouts.cancel')}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                                {confirming && (
                                                    <tr>
                                                        <td colSpan={5}>
                                                            <div className="stack" style={{ '--gap': 'var(--s-2)' } as React.CSSProperties}>
                                                                <p className="small" style={{ margin: 0 }}>
                                                                    {p.status === 'awaiting_funding'
                                                                        ? t('staff.payouts.cancel_confirm_wise')
                                                                        : p.transferAttempted
                                                                            ? t('staff.payouts.cancel_confirm_attempted', { id: p.id })
                                                                            : t('staff.payouts.cancel_confirm_local')}
                                                                </p>
                                                                <div className="row" style={{ gap: 'var(--s-2)' }}>
                                                                    <button
                                                                        type="button"
                                                                        className="button button-sm button-danger"
                                                                        onClick={() => cancel(p)}
                                                                        disabled={busy !== null}
                                                                        aria-busy={busy === `cancel:${p.id}`}
                                                                    >
                                                                        {t('staff.payouts.cancel_confirm_button', { total: money(p.amountCents) })}
                                                                    </button>
                                                                    <button type="button" className="button button-sm" onClick={() => setConfirm(null)}>
                                                                        {t('staff.payouts.back')}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
};

export default PayoutsPanel;
