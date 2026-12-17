import SEO from '../../components/SEO';
import { formErrorText, type FormError } from './formError';
import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Turnstile } from '@marsidev/react-turnstile';
import { AlertCircle, Check, Eye, EyeOff } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../app/auth';
import {
  IS_ACCOUNTS_SURFACE,
  completePostAuthNavigation,
  getServiceLabelFromRedirect,
  rememberSsoRedirectTarget,
} from '../../lib/domains';
import '../../styles/account.css';

interface PasswordRequirement {
  label: string;
  test: (pw: string) => boolean;
}

const RegisterPage = () => {
  const { t, i18n } = useTranslation();
  const passwordRequirements: PasswordRequirement[] = [
    { label: t('accountUi.min_length'), test: pw => pw.length >= 8 },
    { label: t('accountUi.uppercase'), test: pw => /[A-Z]/.test(pw) },
    { label: t('accountUi.lowercase'), test: pw => /[a-z]/.test(pw) },
    { label: t('accountUi.number'), test: pw => /[0-9]/.test(pw) },
    { label: t('accountUi.special'), test: pw => /[^A-Za-z0-9]/.test(pw) },
  ];

  function getStrength(pw: string): { score: number; label: string; color: string } {
    if (!pw) return { score: 0, label: '', color: 'var(--line-2)' };
    const passed = passwordRequirements.filter(r => r.test(pw)).length;
    if (passed <= 1) return { score: 1, label: t('accountUi.very_weak'), color: 'var(--danger)' };
    if (passed === 2) return { score: 2, label: t('accountUi.weak'), color: 'var(--pumpkin)' };
    if (passed === 3) return { score: 3, label: t('accountUi.fair'), color: 'var(--warning)' };
    if (passed === 4) return { score: 4, label: t('accountUi.strong'), color: 'var(--success)' };
    return              { score: 5, label: t('accountUi.very_strong'), color: 'var(--success)' };
  }

  const [form, setForm] = useState({ username: '', email: '', password: '', website: '' });
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<any>(null);
  const [error, setError] = useState<FormError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailValid, setEmailValid] = useState<boolean | null>(null);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect_to');
  const serviceLabel = getServiceLabelFromRedirect(redirectTo);
  const { user } = useAuth();
  const authRedirectHandledRef = useRef(false);

  useEffect(() => {
    if (redirectTo) {
      rememberSsoRedirectTarget(redirectTo);
    }
  }, [redirectTo]);

  useEffect(() => {
    if (!user || authRedirectHandledRef.current) return;
    authRedirectHandledRef.current = true;
    void completePostAuthNavigation(redirectTo, navigate, IS_ACCOUNTS_SURFACE ? '/settings' : '/');
  }, [navigate, redirectTo, user]);

  const validateEmail = (email: string) =>
    Boolean(String(email).toLowerCase().match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/));

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setForm({ ...form, email: val });
    if (emailTouched) setEmailValid(val === '' ? null : validateEmail(val));
  };

  const handleEmailBlur = () => {
    setEmailTouched(true);
    setEmailValid(form.email === '' ? null : validateEmail(form.email));
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, password: e.target.value });
    if (!passwordTouched && e.target.value.length > 0) setPasswordTouched(true);
  };

  const strength = getStrength(form.password);
  const allRequirementsMet = passwordRequirements.every(r => r.test(form.password));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.website) return;

    setEmailTouched(true);
    const isEmailValid = validateEmail(form.email);
    setEmailValid(isEmailValid);
    setPasswordTouched(true);

    if (!isEmailValid) { setError({ key: 'accountUi.invalid_email' }); return; }
    if (!allRequirementsMet) { setError({ key: 'accountUi.password_requirements' }); return; }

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
      const language = i18n.language ? i18n.language.split('-')[0] : 'en';
      await api.post('/auth/register', {
        ...form,
        captchaToken: currentToken,
        language,
        redirectTo: redirectTo || undefined,
      });
      navigate('/check-email', { state: { email: form.email, redirectTo } });
    } catch (err: any) {
      setError({ key: 'accountUi.registration_failed', detail: err.response?.data?.error });
    } finally {
      setIsSubmitting(false);
    }
  };

  const emailIsInvalid = emailTouched && emailValid === false;
  const emailIsValid   = emailTouched && emailValid === true;
  const showStrengthMeter = passwordTouched && form.password.length > 0;

  const title = t('auth.register_title');
  const cut = title.lastIndexOf(' ') + 1;
  const metCount = passwordRequirements.filter(r => r.test(form.password)).length;

  return (
    <div className="ac-auth">
      <SEO title={t('nav.register')} />
      <div className="panel panel-fg ac-card">
        <div className="ac-card-head">
          <h1 className="h1">{title.slice(0, cut)}<span className="mark">{title.slice(cut)}</span></h1>
          {serviceLabel && (
            <p className="small">{t('accountUi.register_service', { service: serviceLabel })}</p>
          )}
        </div>

        <form className="stack" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="notice notice-danger ac-alert" role="alert">
              <span className="mark-box mark-box-danger"><AlertCircle /></span>
              <p className="notice-text">{formErrorText(error, t)}</p>
            </div>
          )}

          <input type="text" hidden tabIndex={-1}
            onChange={e => setForm({ ...form, website: e.target.value })} />

          <label className="field" htmlFor="username">
            <span className="field-label">{t('auth.username')}</span>
            <span className="control">
              <input
                id="username" name="username" className="input" type="text" placeholder="johndoe"
                onChange={e => setForm({ ...form, username: e.target.value })}
                required disabled={isSubmitting} autoComplete="username"
                autoCapitalize="none" spellCheck={false}
              />
            </span>
          </label>

          <label className="field" htmlFor="email">
            <span className="field-label">{t('auth.email')}</span>
            <span className={`control${emailIsValid ? ' ac-valid' : ''}`}>
              <input
                id="email"
                name="email"
                className="input"
                type="email" placeholder="you@company.com"
                value={form.email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                required disabled={isSubmitting} autoComplete="email"
                aria-invalid={emailIsInvalid || undefined}
              />
              {emailIsValid && <Check className="ac-ok" />}
            </span>
            {emailIsInvalid && (
              <span className="field-error"><AlertCircle size={14} />{t('accountUi.invalid_email')}</span>
            )}
            {emailIsValid && (
              <span className="field-hint ac-hint-ok">{t('accountUi.valid_email')}</span>
            )}
          </label>

          <div className="field">
            <label className="field-label" htmlFor="password">{t('auth.password')}</label>
            <span className="control">
              <input
                id="password"
                name="password"
                className="input"
                type={showPassword ? 'text' : 'password'}
                placeholder={t('accountUi.create_password')}
                value={form.password}
                onChange={handlePasswordChange}
                required disabled={isSubmitting} autoComplete="new-password"
              />
              <button
                type="button"
                className="ac-eye"
                onClick={() => setShowPassword(p => !p)}
                aria-label={showPassword ? t('accountUi.hide_password') : t('accountUi.show_password')}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </span>

            {showStrengthMeter && (
              <div className="ac-strength" style={{ '--tone': strength.color } as React.CSSProperties}>
                <div className="ac-strength-bars">
                  {[1, 2, 3, 4, 5].map(i => (
                    <span key={i} data-on={strength.score >= i || undefined} />
                  ))}
                </div>

                <div className="row small">
                  <span className="ac-strength-label">{strength.label}</span>
                  <span className="spacer" />
                  <span>{t('accountUi.met_requirements', { count: metCount, total: passwordRequirements.length })}</span>
                </div>

                <ul className="ac-reqs">
                  {passwordRequirements.map((req, idx) => {
                    const met = req.test(form.password);
                    return (
                      <li key={idx} data-state={met ? 'met' : passwordTouched ? 'unmet' : undefined}>
                        <span className="mark-box mark-box-success">{met && <Check />}</span>
                        {req.label}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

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

          <button className="button button-primary button-lg button-block" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting ? t('accountUi.creating_account') : t('auth.create_account')}
          </button>
        </form>

        <p className="small ac-center">
          <Trans i18nKey="accountUi.register_consent" components={{ terms: <Link to="/terms" className="link" />, privacy: <Link to="/privacy" className="link" /> }} />
        </p>

        <p className="ac-card-foot small">
          {t('auth.have_account')}{' '}
          <Link
            to={redirectTo ? `/login?redirect_to=${encodeURIComponent(redirectTo)}` : '/login'}
            className="link link-pumpkin"
          >
            {t('auth.sign_in')}
          </Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
