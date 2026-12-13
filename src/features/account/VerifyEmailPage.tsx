import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import api from '../../lib/api';
import {
    IS_ACCOUNTS_SURFACE,
    completePostAuthNavigation,
    rememberSsoRedirectTarget,
} from '../../lib/domains';
import { SecuritySetupCards } from '../../components/SecuritySetupCards';
import { Check, AlertCircle } from 'lucide-react';
import '../../styles/account.css';

const VerifyEmailPage: React.FC = () => {
    const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
    const [error, setError] = useState<string | null>(null);
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { login, refreshUser } = useAuth();
    const verifiedTokenRef = useRef<string | null>(null);

    const token = searchParams.get('token');
    const queryRedirectTo = searchParams.get('redirect_to');
    const [redirectTarget, setRedirectTarget] = useState<string | null>(queryRedirectTo);

    useEffect(() => {
        if (queryRedirectTo) {
            rememberSsoRedirectTarget(queryRedirectTo);
            setRedirectTarget(queryRedirectTo);
        }
    }, [queryRedirectTo]);

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setError('No verification token found.');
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
            } catch (err: any) {
                const refreshed = await refreshUser?.();
                if (refreshed) {
                    setStatus('success');
                    return;
                }
                setStatus('error');
                setError(err.response?.data?.error || 'Verification failed. The link may be invalid or expired.');
            }
        };

        void verify();
    }, [login, refreshUser, token]);

    return (
        <div className="ac-auth">
            {status === 'verifying' && (
                <div className="panel panel-fg ac-card" role="status">
                    <div className="ac-card-head">
                        <span className="loading" />
                        <h1 className="h1">Verifying your email address...</h1>
                        <p className="small">Please wait while we confirm your credentials.</p>
                    </div>
                </div>
            )}

            {status === 'success' && (
                <div className="ac-wide stack">
                    <div className="notice notice-success ac-alert" role="status">
                        <span className="mark-box mark-box-success"><Check /></span>
                        <p className="notice-text"><strong>Email verified successfully! Welcome to PumpkinMC.</strong></p>
                    </div>

                    <SecuritySetupCards
                        title="Protect Your Account (Recommended)"
                        description="Add an extra layer of security before you get started. Choose passkeys (biometrics) or an authenticator app. You can also do this later."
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
                        <h1 className="h1">Verification <span className="mark ac-mark-danger">Failed</span></h1>
                        <p className="small">{error}</p>
                    </div>
                    <button
                        className="button button-primary button-block"
                        onClick={() => navigate('/register')}
                    >
                        Return to Registration
                    </button>
                </div>
            )}
        </div>
    );
};

export default VerifyEmailPage;