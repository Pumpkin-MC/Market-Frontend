import SEO from '../../components/SEO';
import { Trans, useTranslation } from 'react-i18next';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/useAuth';
import api from '../../lib/api';
import { formErrorText, type FormError } from './formError';
import {
    IS_ACCOUNTS_SURFACE,
    completePostAuthNavigation,
    rememberSsoRedirectTarget,
} from '../../lib/domains';
import { SecuritySetupCards } from '../../components/SecuritySetupCards';
import { Check, AlertCircle } from 'lucide-react';
import '../../styles/account.css';
import { apiErrorDetail } from '../../lib/errors';

const VerifyEmailPage: React.FC = () => {
    const { t } = useTranslation();
    const [verifyStatus, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
    const [verifyError, setError] = useState<FormError | null>(null);
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { login, refreshUser } = useAuth();
    const verifiedTokenRef = useRef<string | null>(null);

    const token = searchParams.get('token');
    const queryRedirectTo = searchParams.get('redirect_to');
    const [redirectTarget, setRedirectTarget] = useState<string | null>(queryRedirectTo);
    const [prevQueryRedirectTo, setPrevQueryRedirectTo] = useState(queryRedirectTo);
    if (prevQueryRedirectTo !== queryRedirectTo) {
        setPrevQueryRedirectTo(queryRedirectTo);
        if (queryRedirectTo) {
            setRedirectTarget(queryRedirectTo);
        }
    }

    const status = token ? verifyStatus : 'error';
    const error: FormError | null = token ? verifyError : { key: 'accountUi.missing_token' };

    useEffect(() => {
        if (queryRedirectTo) {
            rememberSsoRedirectTarget(queryRedirectTo);
        }
    }, [queryRedirectTo]);

    useEffect(() => {
        if (!token) {
            return;
        }

        if (verifiedTokenRef.current === token) {
            return;
        }
        verifiedTokenRef.current = token;

        const verify = async () => {
            try {
                const res = await api.post('/auth/verify-email', { token });

                if (res.data?.redirect_to) {
                    rememberSsoRedirectTarget(res.data.redirect_to);
                    setRedirectTarget(res.data.redirect_to);
                }

                if (res.data?.token) {
                    login(res.data.token);
                }

                setStatus('success');
            } catch (err) {
                const refreshed = await refreshUser?.();
                if (refreshed) {
                    setStatus('success');
                    return;
                }
                setStatus('error');
                setError({ key: 'accountUi.verification_error', detail: apiErrorDetail(err) });
            }
        };

        void verify();
    }, [login, refreshUser, token]);

    return (
        <div className="ac-auth">
            <SEO title={t('sharedUi.verify_email')} />
            {status === 'verifying' && (
                <div className="panel panel-fg ac-card" role="status">
                    <div className="ac-card-head">
                        <span className="loading" />
                        <h1 className="h1">{t('accountUi.verifying_email')}</h1>
                        <p className="small">{t('accountUi.checking_credentials')}</p>
                    </div>
                </div>
            )}

            {status === 'success' && (
                <div className="ac-wide stack">
                    <div className="notice notice-success ac-alert" role="status">
                        <span className="mark-box mark-box-success"><Check /></span>
                        <p className="notice-text"><strong>{t('accountUi.verified_email')}</strong></p>
                    </div>

                    <SecuritySetupCards
                        title={t('accountUi.recommended_security')}
                        description={t('accountUi.recommended_security_desc')}
                        canSkip={true}
                        onSkip={() => {
                            void completePostAuthNavigation(
                                redirectTarget,
                                navigate,
                                IS_ACCOUNTS_SURFACE ? '/settings' : '/'
                            );
                        }}
                        onComplete={() => {
                            void completePostAuthNavigation(
                                redirectTarget,
                                navigate,
                                IS_ACCOUNTS_SURFACE ? '/settings' : '/'
                            );
                        }}
                    />
                </div>
            )}

            {status === 'error' && (
                <div className="panel panel-fg ac-card">
                    <div className="ac-card-head">
                        <span className="ac-badge ac-badge-danger"><AlertCircle /></span>
                        <h1 className="h1"><Trans i18nKey="accountUi.verify_failed" components={{ accent: <span className="mark ac-mark-danger" /> }} /></h1>
                        <p className="small">{error && formErrorText(error, t)}</p>
                    </div>
                    <button
                        className="button button-primary button-block"
                        onClick={() => navigate('/register')}
                    >
                        {t('accountUi.back_to_registration')}
                    </button>
                </div>
            )}
        </div>
    );
};

export default VerifyEmailPage;