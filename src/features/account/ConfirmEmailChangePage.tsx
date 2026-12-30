import SEO from '../../components/SEO';
import { Trans, useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Check } from 'lucide-react';
import api from '../../lib/api';
import '../../styles/account.css';
import { useAuth } from '../../app/auth';

const ConfirmEmailChangePage = () => {
    const { t } = useTranslation();
    const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
    const [error, setError] = useState<string | null>(null);
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { login } = useAuth();
    const confirmedTokenRef = useRef<string | null>(null);
    const token = searchParams.get('token');

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setError(null);
            return;
        }

        if (confirmedTokenRef.current === token) {
            return;
        }
        confirmedTokenRef.current = token;

        let redirectTimer: ReturnType<typeof setTimeout> | null = null;

        const verify = async () => {
            try {
                const res = await api.post('/user/confirm-email-change', { token });

                if (res.data?.token) {
                    login(res.data.token);
                }

                setStatus('success');

                redirectTimer = setTimeout(() => {
                    navigate('/settings');
                }, 3000);
            } catch (err: any) {
                setStatus('error');
                setError(err.response?.data?.error || null);
            }
        };

        void verify();

        return () => {
            if (redirectTimer) {
                clearTimeout(redirectTimer);
            }
        };
    }, [login, navigate, token]);

    return (
        <div className="ac-auth">
            <SEO title={t('sharedUi.confirm_email')} />
            <div className="panel panel-fg ac-card" role="status">
                {status === 'verifying' && (
                    <div className="ac-card-head">
                        <span className="loading" />
                        <h1 className="h1">{t('accountUi.checking_new_email')}</h1>
                    </div>
                )}
                {status === 'success' && (
                    <div className="ac-card-head">
                        <span className="ac-badge ac-badge-success"><Check /></span>
                        <h1 className="h1"><Trans i18nKey="accountUi.email_updated" components={{ accent: <span className="mark" /> }} /></h1>
                        <p className="small">{t('accountUi.new_email_redirect')}</p>
                    </div>
                )}
                {status === 'error' && (
                    <div className="ac-card-head">
                        <span className="ac-badge ac-badge-danger"><AlertCircle /></span>
                        <h1 className="h1"><Trans i18nKey="accountUi.update_failed" components={{ accent: <span className="mark ac-mark-danger" /> }} /></h1>
                        <p className="body">{error || (token ? t('accountUi.verification_error') : t('accountUi.missing_token'))}</p>
                        <p className="small">{t('accountUi.update_email_again')}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ConfirmEmailChangePage;
