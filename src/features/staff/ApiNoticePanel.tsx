import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, Send, Eye, AlertTriangle, CheckCircle, FlaskConical } from 'lucide-react';
import api from '../../lib/api';
import {
    CURRENT_PUMPKIN_VERSION,
    REQUIRED_PUMPKIN_API_VERSION,
} from '../../lib/pumpkinApi';

interface AffectedPluginPreview {
    name: string;
    public_id: string;
    api_version?: string | null;
}

interface RecipientPreview {
    user_id: number;
    username: string;
    email: string;
    plugins: AffectedPluginPreview[];
}

interface DryRunResult {
    campaign_key: string;
    pumpkin_version: string;
    required_api_version: string;
    affected_plugins_count: number;
    pending_recipients_count: number;
    already_sent_count: number;
    recipients_preview: RecipientPreview[];
}

interface Props {
    defaultTestEmail?: string | null;
}

const extractErr = (err: any, fallback: string) => {
    const data = err?.response?.data;
    if (typeof data === 'string' && data.trim()) return data;
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
    if (typeof data?.message === 'string' && data.message.trim()) return data.message;
    return err?.message || fallback;
};

const ApiNoticePanel: React.FC<Props> = ({ defaultTestEmail }) => {
    const { t, i18n } = useTranslation();
    const [campaignKey, setCampaignKey] = useState(
        `pumpkin-${CURRENT_PUMPKIN_VERSION}-api-${REQUIRED_PUMPKIN_API_VERSION}`,
    );
    const [pumpkinVersion, setPumpkinVersion] = useState(CURRENT_PUMPKIN_VERSION);
    const [requiredApiVersion, setRequiredApiVersion] = useState(REQUIRED_PUMPKIN_API_VERSION);
    const [migrationUrl, setMigrationUrl] = useState('');
    const [includeTeamMembers, setIncludeTeamMembers] = useState(true);
    const [testEmail, setTestEmail] = useState(defaultTestEmail || '');

    const [busyAction, setBusyAction] = useState<'dry_run' | 'test' | 'send' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [statusNotice, setStatusNotice] = useState<string | null>(null);
    const [dryRunResult, setDryRunResult] = useState<DryRunResult | null>(null);
    const [confirmSend, setConfirmSend] = useState(false);

    const buildBasePayload = () => ({
        campaign_key: campaignKey.trim(),
        pumpkin_version: pumpkinVersion.trim(),
        required_api_version: requiredApiVersion.trim(),
        migration_url: migrationUrl.trim() || undefined,
        include_team_members: includeTeamMembers,
    });

    const handleDryRun = async () => {
        if (busyAction) return;
        setBusyAction('dry_run');
        setError(null);
        setStatusNotice(null);
        setConfirmSend(false);
        try {
            const res = await api.post('/admin/notifications/api-update', {
                ...buildBasePayload(),
                dry_run: true,
            });
            setDryRunResult(res.data);
        } catch (err: any) {
            setError(extractErr(err, t('staff.notifications.err_dry_run', 'Failed to run recipient preview')));
        } finally {
            setBusyAction(null);
        }
    };

    const handleSendTest = async () => {
        if (busyAction || !testEmail.trim()) return;
        setBusyAction('test');
        setError(null);
        setStatusNotice(null);
        try {
            const res = await api.post('/admin/notifications/api-update', {
                ...buildBasePayload(),
                test_email: testEmail.trim(),
            });
            setStatusNotice(
                t('staff.notifications.test_sent_notice', {
                    email: res.data?.test_email || testEmail.trim(),
                    defaultValue: 'Preview email sent to {{email}}. Check your inbox before dispatching the campaign.',
                }),
            );
        } catch (err: any) {
            setError(extractErr(err, t('staff.notifications.err_test', 'Failed to send test email')));
        } finally {
            setBusyAction(null);
        }
    };

    const handleSendCampaign = async () => {
        if (busyAction || !confirmSend) return;
        setBusyAction('send');
        setError(null);
        setStatusNotice(null);
        try {
            const res = await api.post('/admin/notifications/api-update', {
                ...buildBasePayload(),
                dry_run: false,
            });
            if (res.data?.status === 'nothing_to_send') {
                setStatusNotice(
                    t('staff.notifications.nothing_to_send', 'All affected developers have already been notified for this campaign key.'),
                );
            } else {
                const queued = res.data?.queued_recipients_count ?? 0;
                setStatusNotice(
                    t('staff.notifications.queued_notice', {
                        count: queued,
                        campaign: res.data?.campaign_key || campaignKey.trim(),
                        defaultValue: 'Campaign "{{campaign}}" queued in the background for {{count}} developer(s).',
                    }),
                );
            }
            setConfirmSend(false);
        } catch (err: any) {
            setError(extractErr(err, t('staff.notifications.err_send', 'Failed to launch email campaign')));
        } finally {
            setBusyAction(null);
        }
    };

    return (
        <div className="stack" style={{ '--gap': 'var(--s-5)' } as React.CSSProperties}>
            <section className="panel">
                <div className="panel-head">
                    <Mail className="pumpkin" size={18} />
                    <h2 className="h3">{t('staff.notifications.title', 'Developer API-Update Notice')}</h2>
                    <span className="tag tag-pumpkin">{t('staff.notifications.admin_only', 'Admin Only')}</span>
                </div>
                <div className="panel-body stack" style={{ '--gap': 'var(--s-4)' } as React.CSSProperties}>
                    <p className="muted" style={{ margin: 0 }}>
                        {t(
                            'staff.notifications.subtitle',
                            'Notify owners (and optional studio admin/developer members) of published plugins targeting an older or undetected Pumpkin API version. Uses a locked server-side email template and skips already-notified recipients for the same campaign key.',
                        )}
                    </p>

                    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 'var(--s-3)' }}>
                        <label className="field">
                            <span className="label">{t('staff.notifications.campaign_key', 'Campaign Key (Idempotency)')}</span>
                            <input
                                type="text"
                                className="input mono"
                                value={campaignKey}
                                onChange={e => {
                                    setCampaignKey(e.target.value);
                                    setDryRunResult(null);
                                    setConfirmSend(false);
                                }}
                                placeholder="pumpkin-0.3-api-0.2"
                            />
                        </label>
                        <label className="field">
                            <span className="label">{t('staff.notifications.pumpkin_version', 'Pumpkin Version')}</span>
                            <input
                                type="text"
                                className="input mono"
                                value={pumpkinVersion}
                                onChange={e => {
                                    setPumpkinVersion(e.target.value);
                                    setDryRunResult(null);
                                    setConfirmSend(false);
                                }}
                                placeholder="0.3"
                            />
                        </label>
                        <label className="field">
                            <span className="label">{t('staff.notifications.required_api', 'Required API Version')}</span>
                            <input
                                type="text"
                                className="input mono"
                                value={requiredApiVersion}
                                onChange={e => {
                                    setRequiredApiVersion(e.target.value);
                                    setDryRunResult(null);
                                    setConfirmSend(false);
                                }}
                                placeholder="0.2"
                            />
                        </label>
                    </div>

                    <label className="field">
                        <span className="label">{t('staff.notifications.migration_url', 'Migration Guide URL (optional, https://)')}</span>
                        <input
                            type="url"
                            className="input"
                            value={migrationUrl}
                            onChange={e => setMigrationUrl(e.target.value)}
                            placeholder="https://docs.pumpkinmc.org/plugin-dev/migration-0.2"
                        />
                    </label>

                    <label className="row" style={{ gap: '8px', cursor: 'pointer', width: 'fit-content' }}>
                        <input
                            type="checkbox"
                            checked={includeTeamMembers}
                            onChange={e => {
                                setIncludeTeamMembers(e.target.checked);
                                setDryRunResult(null);
                                setConfirmSend(false);
                            }}
                        />
                        <span className="small">
                            {t('staff.notifications.include_team', 'Include studio team members with admin or developer roles')}
                        </span>
                    </label>

                    <div className="row" style={{ flexWrap: 'wrap', gap: 'var(--s-3)', alignItems: 'flex-end' }}>
                        <button
                            type="button"
                            className="button button-primary"
                            onClick={handleDryRun}
                            disabled={busyAction !== null || !campaignKey.trim()}
                            aria-busy={busyAction === 'dry_run'}
                        >
                            <Eye size={16} />
                            {busyAction === 'dry_run'
                                ? t('staff.notifications.running_preview', 'Checking recipients...')
                                : t('staff.notifications.btn_dry_run', '1. Preview Recipients (Dry Run)')}
                        </button>

                        <div className="row" style={{ gap: 'var(--s-2)', flex: '1 1 280px', alignItems: 'center' }}>
                            <input
                                type="email"
                                className="input"
                                value={testEmail}
                                onChange={e => setTestEmail(e.target.value)}
                                placeholder="you@pumpkinmc.org"
                                aria-label={t('staff.notifications.test_email', 'Test preview email')}
                            />
                            <button
                                type="button"
                                className="button"
                                onClick={handleSendTest}
                                disabled={busyAction !== null || !testEmail.trim() || !campaignKey.trim()}
                                aria-busy={busyAction === 'test'}
                            >
                                <FlaskConical size={16} />
                                {busyAction === 'test'
                                    ? t('staff.notifications.sending_test', 'Sending...')
                                    : t('staff.notifications.btn_test', '2. Send Test Email')}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="notice notice-danger" role="alert">
                            <span className="mark-box mark-box-danger"><AlertTriangle /></span>
                            <p className="notice-text">{error}</p>
                        </div>
                    )}

                    {statusNotice && (
                        <div className="notice notice-success" role="status">
                            <span className="mark-box mark-box-success"><CheckCircle /></span>
                            <p className="notice-text">{statusNotice}</p>
                        </div>
                    )}
                </div>
            </section>

            {dryRunResult && (
                <section className="panel">
                    <div className="panel-head">
                        <Eye className="pumpkin" size={18} />
                        <h3 className="h3">{t('staff.notifications.preview_title', 'Dry-Run Preview')}</h3>
                        <span className="tag mono">{dryRunResult.campaign_key}</span>
                    </div>
                    <div className="panel-body stack" style={{ '--gap': 'var(--s-4)' } as React.CSSProperties}>
                        <div className="sf-kpis">
                            <div className="sf-kpi">
                                <span className="label">{t('staff.notifications.affected_plugins', 'Affected Plugins')}</span>
                                <span className="sf-kpi-val">{dryRunResult.affected_plugins_count.toLocaleString(i18n.language)}</span>
                            </div>
                            <div className="sf-kpi">
                                <span className="label">{t('staff.notifications.pending_recipients', 'Pending Recipients')}</span>
                                <span className="sf-kpi-val">{dryRunResult.pending_recipients_count.toLocaleString(i18n.language)}</span>
                            </div>
                            <div className="sf-kpi">
                                <span className="label">{t('staff.notifications.already_sent', 'Already Notified')}</span>
                                <span className="sf-kpi-val">{dryRunResult.already_sent_count.toLocaleString(i18n.language)}</span>
                            </div>
                        </div>

                        {dryRunResult.recipients_preview.length > 0 ? (
                            <div className="scroll-x">
                                <table className="ledger">
                                    <thead>
                                        <tr>
                                            <th>{t('staff.notifications.col_developer', 'Developer')}</th>
                                            <th>{t('staff.notifications.col_email', 'Email')}</th>
                                            <th>{t('staff.notifications.col_plugins', 'Affected Plugins')}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {dryRunResult.recipients_preview.map(r => (
                                            <tr key={r.user_id}>
                                                <td><strong>@{r.username}</strong></td>
                                                <td className="mono small">{r.email}</td>
                                                <td>
                                                    <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
                                                        {r.plugins.map(p => (
                                                            <span key={p.public_id} className="tag">
                                                                {p.name}{' '}
                                                                <span className="mono muted">
                                                                    ({p.api_version ? `v${p.api_version}` : t('staffUi.unknown')})
                                                                </span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="muted" style={{ margin: 0 }}>
                                {t('staff.notifications.no_pending', 'No pending recipients match this filter.')}
                            </p>
                        )}

                        {dryRunResult.pending_recipients_count > 0 && (
                            <div className="notice notice-warning">
                                <span className="mark-box mark-box-warning"><AlertTriangle /></span>
                                <div className="notice-text stack" style={{ '--gap': 'var(--s-2)' } as React.CSSProperties}>
                                    <label className="row" style={{ gap: '8px', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={confirmSend}
                                            onChange={e => setConfirmSend(e.target.checked)}
                                        />
                                        <strong>
                                            {t('staff.notifications.confirm_checkbox', {
                                                count: dryRunResult.pending_recipients_count,
                                                defaultValue: 'I have reviewed the preview and want to send emails to {{count}} developer(s).',
                                            })}
                                        </strong>
                                    </label>
                                    <div>
                                        <button
                                            type="button"
                                            className="button button-danger button-sm"
                                            onClick={handleSendCampaign}
                                            disabled={!confirmSend || busyAction !== null}
                                            aria-busy={busyAction === 'send'}
                                        >
                                            <Send size={14} />
                                            {busyAction === 'send'
                                                ? t('staff.notifications.sending_campaign', 'Queueing campaign...')
                                                : t('staff.notifications.btn_send', {
                                                      count: dryRunResult.pending_recipients_count,
                                                      defaultValue: '3. Send to {{count}} Developer(s)',
                                                  })}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            )}
        </div>
    );
};

export default ApiNoticePanel;
