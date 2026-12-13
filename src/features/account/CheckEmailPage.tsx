import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '../../app/auth';
import { IS_ACCOUNTS_SURFACE, completePostAuthNavigation } from '../../lib/domains';
import '../../styles/account.css';

const CheckEmailPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, refreshUser } = useAuth();
    const handledRef = useRef(false);
    const state = (location.state as { email?: string; redirectTo?: string | null } | null) || null;
    const email = state?.email || 'your email address';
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
            <div className="panel panel-fg ac-card">
                <div className="ac-card-head">
                    <span className="ac-badge"><Mail /></span>
                    <h1 className="h1">Check Your <span className="mark">Inbox</span></h1>
                </div>
                <p className="body">We've sent a verification link to <strong>{email}</strong>.</p>
                <p className="small">Please click the link in the email to activate your account. The link will expire in 15 minutes.</p>
                <p className="ac-card-foot small">
                    Didn't receive the email? Check your spam folder or try registering again.
                </p>
            </div>
        </div>
    );
};

export default CheckEmailPage;
