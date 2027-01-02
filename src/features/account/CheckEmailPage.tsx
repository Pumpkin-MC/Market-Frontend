import SEO from '../../components/SEO';
import { Trans, useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '../../app/useAuth';
import { IS_ACCOUNTS_SURFACE, completePostAuthNavigation } from '../../lib/domains';
import '../../styles/account.css';

const CheckEmailPage = () => {
    const { t } = useTranslation();
    const location = useLocation();
    const navigate = useNavigate();
    const { user, refreshUser } = useAuth();
    const handledRef = useRef(false);
    const state = (location.state as { email?: string; redirectTo?: string | null } | null) || null;
    const email = state?.email || t('accountUi.your_email');
    const redirectTo = state?.redirectTo || null;

    useEffect(() => {
        if (!user || handledRef.current) return;
        handledRef.current = true;
        void completePostAuthNavigation(
            redirectTo,
            navigate,
            IS_ACCOUNTS_SURFACE ? '/settings' : '/'
        );
    }, [navigate, redirectTo, user]);

    useEffect(() => {
        if (user) return;
        const syncOnFocus = () => {
            if (document.visibilityState === 'visible') {
                void refreshUser?.();
            }
        };
        window.addEventListener('focus', syncOnFocus);
        document.addEventListener('visibilitychange', syncOnFocus);
        return () => {
            window.removeEventListener('focus', syncOnFocus);
            document.removeEventListener('visibilitychange', syncOnFocus);
        };
    }, [refreshUser, user]);

    return (
        <div className="ac-auth">
            <SEO title={t('sharedUi.check_email')} />
            <div className="panel panel-fg ac-card">
                <div className="ac-card-head">
                    <span className="ac-badge"><Mail /></span>
                    <h1 className="h1"><Trans i18nKey="accountUi.check_inbox" components={{ accent: <span className="mark" /> }} /></h1>
                </div>
                <p className="body"><Trans i18nKey="accountUi.verification_sent" values={{ email }} components={{ strong: <strong /> }} /></p>
                <p className="small">{t('accountUi.verify_link_hint')}</p>
                <p className="ac-card-foot small">
                    {t('accountUi.verify_not_received')}
                </p>
            </div>
        </div>
    );
};

export default CheckEmailPage;
