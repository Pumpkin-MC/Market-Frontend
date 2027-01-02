import React, { useState, useEffect } from 'react';
import { Check, CircleAlert, Rocket, X } from 'lucide-react';
import api from '../../../lib/api';
import { studioError, useStudioMessage } from '../useStudioMessage';
import { useTranslation } from 'react-i18next';
import '../../../styles/studio.css';
import { useDialog } from '../../../hooks/useDialog';

export interface PublishReadiness {
    nameReady: boolean;
    categoryReady: boolean;
    descriptionReady: boolean;
    previewReady: boolean;
    screenshotsReady: boolean;
    screenshotsCount: number;
    binaryReady: boolean;
    binaryVersion: string | null;
    apiVersion: string | null;
    pricingReady: boolean;
    securityReady: boolean;
    canPublish: boolean;
    missingRequirements: string[];
}

interface Props {
    isOpen: boolean;
    pluginId: number;
    pluginName: string;
    isPublished?: boolean;
    onClose: () => void;
    onPublished: () => void;
    onNavigateTab: (tabKey: string) => void;
}

export const PublishReadinessModal: React.FC<Props> = ({
    isOpen,
    pluginId,
    pluginName,
    onClose,
    onPublished,
    onNavigateTab,
}) => {
    const { t } = useTranslation();
    const [readiness, setReadiness] = useState<PublishReadiness | null>(null);
    const [loading, setLoading] = useState(true);
    const [publishing, setPublishing] = useState(false);
    const [error, setError] = useStudioMessage(t);
    const [publishStatus, setPublishStatus] = useState<'published' | 'under_review' | null>(null);
    const dialog = useDialog<HTMLDivElement>(isOpen, onClose);

    useEffect(() => {
        const fetchReadiness = async () => {
            setLoading(true);
            setPublishStatus(null);
            setError(null);
            try {
                const res = await api.get<PublishReadiness>(`/plugins/${pluginId}/readiness`);
                setReadiness(res.data);
            } catch (err) {
                setError(studioError(err, 'studioUi.readiness_failed'));
            } finally {
                setLoading(false);
            }
        };
        if (isOpen) {
            fetchReadiness();
        }
    }, [isOpen, pluginId, setError]);

    const handlePublish = async () => {
        setPublishing(true);
        setError(null);
        try {
            const res = await api.post(`/plugins/${pluginId}/publish`);
            setPublishStatus(res.data?.status === 'published' ? 'published' : 'under_review');
            onPublished();
            setTimeout(() => {
                onClose();
            }, 1800);
        } catch (err) {
            setError(studioError(err, 'studioUi.submit_failed'));
        } finally {
            setPublishing(false);
        }
    };

    if (!isOpen) return null;

    const checks = readiness ? [
        { ready: readiness.nameReady, title: t('studio.readiness.check_name_title'), ok: pluginName, missing: t('studio.readiness.check_name_missing'), tab: 'listing', fix: t('studio.readiness.fix_listing') },
        { ready: readiness.categoryReady, title: t('studio.readiness.check_category_title'), ok: t('studio.readiness.check_category_ok'), missing: t('studio.readiness.check_category_missing'), tab: 'listing', fix: t('studio.readiness.fix_listing') },
        { ready: readiness.descriptionReady, title: t('studio.readiness.check_desc_title'), ok: t('studio.readiness.check_desc_ok'), missing: t('studio.readiness.check_desc_missing'), tab: 'listing', fix: t('studio.readiness.fix_listing') },
        { ready: readiness.previewReady, title: t('studio.readiness.check_icon_title'), ok: t('studio.readiness.check_icon_ok'), missing: t('studio.readiness.check_icon_missing'), tab: 'listing', fix: t('studio.readiness.fix_icon') },
        { ready: readiness.binaryReady, title: t('studio.readiness.check_wasm_title'), ok: t('studio.readiness.check_wasm_ok', { info: [readiness.binaryVersion ? `v${readiness.binaryVersion}` : t('studio.readiness.badge_ready'), readiness.apiVersion ? `API v${readiness.apiVersion}` : null].filter(Boolean).join(' · ') }), missing: t('studio.readiness.check_wasm_missing'), tab: 'update', fix: t('studio.readiness.fix_binary') },
        { ready: readiness.pricingReady, title: t('studio.readiness.check_pricing_title'), ok: t('studio.readiness.check_pricing_ok'), missing: t('studio.readiness.check_pricing_missing'), tab: 'pricing', fix: t('studio.readiness.fix_pricing') },
        { ready: readiness.securityReady, title: t('studio.readiness.check_security_title'), ok: t('studio.readiness.check_security_ok'), missing: t('studio.readiness.check_security_missing') },
    ] : [];

    return (
        <div className="overlay" onClick={onClose}>
            <div ref={dialog} tabIndex={-1} className="sheet st-sheet" role="dialog" aria-modal="true" aria-labelledby="st-ready-title" onClick={e => e.stopPropagation()}>
                <div className="sheet-head">
                    <div className="stack st-ready-head">
                        <span className="sticker sticker-sm">{t('studio.readiness.badge_publish')}</span>
                        <h3 className="h1" id="st-ready-title">{t('developer.dashboard.publish_checklist_title')}</h3>
                        <p className="small">{t('developer.dashboard.publish_checklist_desc')}</p>
                    </div>
                    <button className="button button-ghost button-icon" onClick={onClose} aria-label={t('common.close')}><X /></button>
                </div>

                <div className="sheet-body">
                    {error && (
                        <div className="notice notice-danger">
                            <span className="sticker sticker-sm sticker-danger">{t('studio.readiness.badge_error')}</span>
                            <p className="notice-text">{error}</p>
                        </div>
                    )}

                    {publishStatus && (
                        <div className="notice notice-success">
                            <span className="sticker sticker-sm sticker-success">
                                {publishStatus === 'published' ? t('studio.readiness.badge_live') : t('developer.dashboard.status_under_review')}
                            </span>
                            <p className="notice-text">
                                <strong>{publishStatus === 'published' ? t('studio.manage.notice_live') : t('studioUi.submitted')}</strong>
                            </p>
                        </div>
                    )}

                    {loading ? (
                        <div className="row small"><span className="loading" />{t('studio.readiness.checking')}</div>
                    ) : readiness ? (
                        <>
                            {readiness.canPublish ? (
                                <div className="notice notice-success">
                                    <span className="sticker sticker-sm sticker-success">{t('studio.readiness.badge_ready')}</span>
                                    <p className="notice-text">
                                        <strong>{t('developer.dashboard.publish_ready_banner')}</strong>{' '}
                                        {t('studio.readiness.ready_desc')}
                                    </p>
                                </div>
                            ) : (
                                <div className="notice notice-warning">
                                    <span className="sticker sticker-sm sticker-warning">{t('studio.readiness.badge_missing')}</span>
                                    <p className="notice-text">
                                        <strong>{t('developer.dashboard.publish_missing_banner')}</strong>{' '}
                                        {t('studio.readiness.missing_count', { count: readiness.missingRequirements.length })}
                                    </p>
                                </div>
                            )}

                            <ul className="st-ready-list">
                                {checks.map(c => (
                                    <li key={c.title}>
                                        <span className={`mark-box ${c.ready ? 'mark-box-success' : 'mark-box-danger'}`}>{c.ready ? <Check /> : <X />}</span>
                                        <span className="st-ready-info">
                                            <strong>{c.title}</strong>
                                            <span className="small">{c.ready ? c.ok : c.missing}</span>
                                        </span>
                                        {!c.ready && c.tab && (
                                            <button className="button button-sm button-flat" onClick={() => { onNavigateTab(c.tab); onClose(); }}>
                                                <CircleAlert />{c.fix}
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : null}
                </div>

                <div className="sheet-foot">
                    <button className="button button-ghost" onClick={onClose}>{t('common.close')}</button>
                    <button
                        className="button button-primary"
                        disabled={!readiness?.canPublish || publishing || Boolean(publishStatus)}
                        aria-busy={publishing}
                        onClick={handlePublish}
                    >
                        <Rocket />
                        {publishing ? t('studio.readiness.submitting') : t('developer.dashboard.btn_confirm_publish', t('studio.readiness.submit_for_review'))}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PublishReadinessModal;
