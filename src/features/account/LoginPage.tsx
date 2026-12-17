import SEO from '../../components/SEO';
import { formErrorText, type FormError } from './formError';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Turnstile } from '@marsidev/react-turnstile';
import { startAuthentication, browserSupportsWebAuthnAutofill } from '@simplewebauthn/browser';
import { Fingerprint, AlertCircle, Check } from 'lucide-react';
import '../../styles/account.css';
import api from '../../lib/api';
import {
  IS_ACCOUNTS_SURFACE,
  completePostAuthNavigation,
  getServiceLabelFromRedirect,
  rememberSsoRedirectTarget,
} from '../../lib/domains';
import { useAuth } from '../../app/auth';

const LoginPage = () => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ email: '', password: '', website: '' });
  const [error, setError] = useState<FormError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailValid, setEmailValid] = useState<boolean | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<any>(null);

  const [requires2fa, setRequires2fa] = useState(false);
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [codeError, setCodeError] = useState<FormError | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect_to');
  const fromPath = (location.state as { from?: string } | null)?.from;
  const serviceLabel = getServiceLabelFromRedirect(redirectTo);
  const subtitle = serviceLabel
    ? t('accountUi.login_service', { service: serviceLabel })
    : t('accountUi.login_subtitle');
  const { user, login } = useAuth();
  const ssoHandledRef = useRef(false);

  const finishSignIn = useCallback(
    async (token: string) => {
      login(token);
      await completePostAuthNavigation(redirectTo, navigate, fromPath);
    },
    [fromPath, login, navigate, redirectTo]
  );

  useEffect(() => {
    if (redirectTo) {
      rememberSsoRedirectTarget(redirectTo);
    }
  }, [redirectTo]);

  useEffect(() => {
    if (!user || ssoHandledRef.current) return;
    if (redirectTo) {
      ssoHandledRef.current = true;
      void completePostAuthNavigation(redirectTo, navigate, fromPath);
    } else if (IS_ACCOUNTS_SURFACE) {
      ssoHandledRef.current = true;
      navigate(fromPath || '/settings', { replace: true });
    }
  }, [fromPath, navigate, redirectTo, user]);

  useEffect(() => {
    if (user) return;
    let active = true;

    const initAutofill = async () => {
      try {
        const supported = await browserSupportsWebAuthnAutofill();
        if (!supported || !active) return;

        const startRes = await api.post('/auth/passkey/login/start', {});
        if (!active) return;

        const rawOptions =
          startRes.data?.options?.publicKey ||
          startRes.data?.options ||
          startRes.data?.publicKey ||
          startRes.data;
        const options = { ...rawOptions };
        if (Array.isArray(options.allowCredentials) && options.allowCredentials.length === 0) {
          delete options.allowCredentials;
        }

        const credential = await startAuthentication({
          optionsJSON: options,
          useBrowserAutofill: true,
        });

        if (!active) return;

        setIsSubmitting(true);
        const finishRes = await api.post('/auth/passkey/login/finish', {
          challengeId: startRes.data.challengeId,
          credential,
        });

        if (finishRes.data.token) {
          ssoHandledRef.current = true;
          await finishSignIn(finishRes.data.token);
        }
      } catch (err: any) {
        if (
          err.name !== 'AbortError' &&
          err.name !== 'NotAllowedError' &&
          err.name !== 'InvalidStateError'
        ) {
          console.debug('WebAuthn conditional autofill not completed:', err);
        }
      } finally {
        if (active) {
          setIsSubmitting(false);
        }
      }
    };

    initAutofill();

    return () => {
      active = false;
    };
  }, [finishSignIn, user]);

  const validateEmail = (email: string) =>
    Boolean(String(email).toLowerCase().match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/));

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setForm({ ...form, email: val });
    if (emailTouched) {
      setEmailValid(val === '' ? null : validateEmail(val));
    }
  };

  const handleEmailBlur = () => {
    setEmailTouched(true);
    setEmailValid(form.email === '' ? null : validateEmail(form.email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (requires2fa) {
      setIsSubmitting(true);
      setError(null);
      setCodeError(null);
      try {
        if (useRecoveryCode) {
          const res = await api.post('/auth/login/recovery-code', {
            tempToken,
            code: recoveryCode.trim(),
          });
          ssoHandledRef.current = true;
          await finishSignIn(res.data.token);
        } else {
          const res = await api.post('/auth/login/2fa', {
            temp_token: tempToken,
            code: totpCode,
          });
          ssoHandledRef.current = true;
          await finishSignIn(res.data.token);
        }
      } catch (err: any) {
        setCodeError({
          key: useRecoveryCode ? 'accountUi.invalid_recovery' : 'accountUi.invalid_otp',
          detail: err.response?.data?.error,
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (form.website) {
      setError({ key: 'accountUi.reload_login' });
      return;
    }

    setEmailTouched(true);
    const isEmailValid = validateEmail(form.email);
    setEmailValid(isEmailValid);

    if (!isEmailValid) {
      setError({ key: 'accountUi.invalid_email' });
      return;
    }

    setIsSubmitting(true);
    setError(null);

    let currentToken = captchaToken;
    if (!currentToken && turnstileRef.current) {
      try {
        currentToken = await turnstileRef.current.getResponsePromise(2000);
      } catch (err) {
        try {
          turnstileRef.current.reset();
          currentToken = await turnstileRef.current.getResponsePromise(4000);
        } catch (resetErr) {
          console.error('Turnstile verification failed:', resetErr);
        }
      }
    }

    if (!currentToken) {
      setError({ key: 'accountUi.captcha_required' });
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await api.post('/auth/login', {
        email: form.email,
        password: form.password,
        captchaToken: currentToken,
      });

      if (res.data.requires_2fa) {
        setRequires2fa(true);
        setTempToken(res.data.temp_token);
      } else {
        ssoHandledRef.current = true;
        await finishSignIn(res.data.token);
      }
    } catch (err: any) {
      setError({ key: 'accountUi.invalid_credentials', detail: err.response?.data?.error });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const startRes = await api.post('/auth/passkey/login/start', {
        email: form.email.trim() || undefined,
      });

      const rawOptions = startRes.data?.options?.publicKey || startRes.data?.options || startRes.data?.publicKey || startRes.data;
      const options = { ...rawOptions };
      if (Array.isArray(options.allowCredentials) && options.allowCredentials.length === 0) {
        delete options.allowCredentials;
      }

      const credential = await startAuthentication({
        optionsJSON: options,
      });

      const finishRes = await api.post('/auth/passkey/login/finish', {
        challengeId: startRes.data.challengeId,
        credential,
      });

      if (finishRes.data.token) {
        ssoHandledRef.current = true;
        await finishSignIn(finishRes.data.token);
      }
    } catch (err: any) {
      if (err.name !== 'NotAllowedError') {
        setError({ key: 'accountUi.passkey_auth_failed', detail: err.response?.data?.error || err.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = t('auth.login_title');
  const cut = title.lastIndexOf(' ') + 1;
  const emailIsInvalid = emailTouched && emailValid === false;
  const emailIsValid   = emailTouched && emailValid === true;

  return (
    <div className="ac-auth">
      <SEO title={t('nav.login')} />
      <div className="panel panel-fg ac-card">
        <div className="ac-card-head">
          <h1 className="h1">{title.slice(0, cut)}<span className="mark">{title.slice(cut)}</span></h1>
          <p className="small">{subtitle}</p>
        </div>

        <form className="stack" onSubmit={handleSubmit} noValidate>
          {!requires2fa && error && (
            <div className="notice notice-danger ac-alert" role="alert">
              <span className="mark-box mark-box-danger"><AlertCircle /></span>
              <p className="notice-text">{formErrorText(error, t)}</p>
            </div>
          )}

          {!requires2fa && (
            <input type="text" hidden tabIndex={-1} autoComplete="off"
              onChange={e => setForm({ ...form, website: e.target.value })} />
          )}

          {requires2fa ? (
            !useRecoveryCode ? (
              <>
                <label className="field" htmlFor="totpCode">
                  <span className="field-label">{t('accountUi.auth_code')}</span>
                  <span className="field-hint">{t('auth.two_factor_prompt')}</span>
                  <span className="control">
                    <input
                      id="totpCode"
                      name="totpCode"
                      className="input ac-code"
                      type="text"
                      placeholder="000000"
                      maxLength={8}
                      value={totpCode}
                      onChange={e => {
                        setCodeError(null);
                        setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      }}
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      disabled={isSubmitting}
                      autoFocus
                      aria-invalid={codeError ? true : undefined}
                    />
                  </span>
                </label>
                <button
                  type="button"
                  className="ac-text-button"
                  onClick={() => { setUseRecoveryCode(true); setCodeError(null); setError(null); }}
                >
                  {t('accountUi.use_recovery')}
                </button>
              </>
            ) : (
              <>
                <label className="field" htmlFor="recoveryCode">
                  <span className="field-label">{t('accountUi.recovery_code')}</span>
                  <span className="field-hint">{t('accountUi.recovery_prompt')}</span>
                  <span className="control">
                    <input
                      id="recoveryCode"
                      name="recoveryCode"
                      className="input ac-code ac-code-sm"
                      type="text"
                      placeholder="xxxx-xxxx-xxxx"
                      value={recoveryCode}
                      onChange={e => {
                        setCodeError(null);
                        setRecoveryCode(e.target.value);
                      }}
                      autoComplete="off"
                      required
                      disabled={isSubmitting}
                      autoFocus
                      aria-invalid={codeError ? true : undefined}
                    />
                  </span>
                </label>
                <button
                  type="button"
                  className="ac-text-button ac-text-button-muted"
                  onClick={() => { setUseRecoveryCode(false); setCodeError(null); setError(null); }}
                >
                  {t('accountUi.back_to_authenticator')}
                </button>
              </>
            )
          ) : (
            <>
              <button
                type="button"
                className="button button-block"
                onClick={handlePasskeyLogin}
                disabled={isSubmitting}
              >
                <Fingerprint /> {t('accountUi.login_passkey')}
              </button>

              <div className="ac-or label">{t('accountUi.login_email')}</div>

              <div className="field">
                <label className="field-label" htmlFor="email">{t('auth.email')}</label>
                <span className={`control${emailIsValid ? ' ac-valid' : ''}`}>
                  <input
                    id="email"
                    name="email"
                    className="input"
                    type="email"
                    placeholder="you@company.com"
                    value={form.email}
                    onChange={handleEmailChange}
                    onBlur={handleEmailBlur}
                    required
                    disabled={isSubmitting}
                    autoComplete="username webauthn"
                    aria-invalid={emailIsInvalid || undefined}
                  />
                  {emailIsValid && <Check className="ac-ok" />}
                </span>
                {emailIsInvalid && (
                  <span className="field-error"><AlertCircle size={14} />{t('accountUi.invalid_email')}</span>
                )}
              </div>

              <div className="field">
                <div className="ac-label-row">
                  <label className="field-label" htmlFor="password">{t('auth.password')}</label>
                  <Link to="/forgot-password" className="link link-pumpkin">
                    {t('auth.forgot_password')}
                  </Link>
                </div>
                <span className="control">
                  <input
                    id="password"
                    name="password"
                    className="input"
                    type="password"
                    placeholder="••••••••"
                    onChange={e => setForm({ ...form, password: e.target.value })}
                    required
                    disabled={isSubmitting}
                    autoComplete="current-password"
                  />
                </span>
              </div>
            </>
          )}

          {!requires2fa && (
            <div className="ac-turnstile">
              <Turnstile
                ref={turnstileRef}
                siteKey="0x4AAAAAAClcSibyhKfR0H6o"
                onSuccess={(token) => setCaptchaToken(token)}
                onExpire={() => setCaptchaToken(null)}
                onError={() => setCaptchaToken(null)}
                options={{ theme: 'dark', appearance: 'interaction-only' } as any}
              />
            </div>
          )}

          <button
            className={`button button-lg button-block ${codeError ? 'button-danger' : 'button-primary'}`}
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              t('common.loading')
            ) : codeError ? (
              <>
                <AlertCircle />
                <span>{formErrorText(codeError, t)} — {t('accountUi.try_again')}</span>
              </>
            ) : requires2fa ? (
              useRecoveryCode ? t('accountUi.verify_recovery') : t('auth.verify_code')
            ) : (
              t('auth.sign_in')
            )}
          </button>
        </form>

        <p className="ac-card-foot small">
          {t('auth.no_account')}{' '}
          <Link
            to={redirectTo ? `/register?redirect_to=${encodeURIComponent(redirectTo)}` : '/register'}
            className="link link-pumpkin"
          >
            {t('auth.create_account')}
          </Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
