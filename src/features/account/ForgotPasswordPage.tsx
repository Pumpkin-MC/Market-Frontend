import SEO from '../../components/SEO';
import { formErrorText, type FormError } from './formError';
import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { AlertCircle, Check } from 'lucide-react';
import { turnstileLanguage } from '../../lib/languages';
import { getTurnstileToken } from '../../lib/turnstile';
import api from '../../lib/api';
import '../../styles/account.css';
import { apiErrorDetail } from '../../lib/errors';

const ForgotPasswordPage = () => {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<FormError | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailValid, setEmailValid] = useState<boolean | null>(null);
  const turnstileRef = useRef<TurnstileInstance | null>(null);

  const validateEmail = (email: string) =>
    Boolean(String(email).toLowerCase().match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/));

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setEmail(val);
    if (emailTouched) {
      setEmailValid(val === '' ? null : validateEmail(val));
    }
  };

  const handleEmailBlur = () => {
    setEmailTouched(true);
    setEmailValid(email === '' ? null : validateEmail(email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    setEmailTouched(true);
    const isEmailValid = validateEmail(email);
    setEmailValid(isEmailValid);

    if (!isEmailValid) {
      setError({ key: 'accountUi.invalid_email' });
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setResetSent(false);

    const currentToken = await getTurnstileToken(turnstileRef);

    if (!currentToken) {
      setError({ key: 'accountUi.captcha_required' });
      setIsSubmitting(false);
      return;
    }

    try {
      await api.post('/auth/forgot-password', { email, captchaToken: currentToken });
      setResetSent(true);
    } catch (err) {
      setError({ key: 'common.error', detail: apiErrorDetail(err) });
      if (turnstileRef.current) {
        try {
          turnstileRef.current.reset();
        } catch {
          // Ignore: the widget may already be unmounted.
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = t('auth.reset_password_title');
  const cut = title.lastIndexOf(' ') + 1;
  const emailIsInvalid = emailTouched && emailValid === false;
  const emailIsValid   = emailTouched && emailValid === true;

  return (
    <div className="ac-auth">
      <SEO title={t('auth.reset_password_title')} />
      <div className="panel panel-fg ac-card">
        <div className="ac-card-head">
          <h1 className="h1">{title.slice(0, cut)}<span className="mark">{title.slice(cut)}</span></h1>
          <p className="small">{t('auth.reset_password_instructions')}</p>
        </div>

        <form className="stack" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="notice notice-danger ac-alert" role="alert">
              <span className="mark-box mark-box-danger"><AlertCircle /></span>
              <p className="notice-text">{formErrorText(error, t)}</p>
            </div>
          )}
          {resetSent && (
            <div className="notice notice-success ac-alert" role="status">
              <span className="mark-box mark-box-success"><Check /></span>
              <p className="notice-text">{t('accountUi.reset_sent')}</p>
            </div>
          )}

          <label className="field" htmlFor="email">
            <span className="field-label">{t('auth.email')}</span>
            <span className={`control${emailIsValid ? ' ac-valid' : ''}`}>
              <input
                id="email"
                name="email"
                className="input"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={handleEmailChange}
                onBlur={handleEmailBlur}
                autoComplete="email"
                required
                disabled={isSubmitting}
                aria-invalid={emailIsInvalid || undefined}
              />
              {emailIsValid && <Check className="ac-ok" />}
            </span>
            {emailIsInvalid && (
              <span className="field-error"><AlertCircle size={14} />{t('accountUi.invalid_email')}</span>
            )}
          </label>

          <div className="ac-turnstile">
            <Turnstile
              ref={turnstileRef}
              siteKey="0x4AAAAAAClcSibyhKfR0H6o"
              options={{
                theme: 'dark',
                appearance: 'interaction-only',
                language: turnstileLanguage(i18n.language),
              }}
            />
          </div>

          <button className="button button-primary button-lg button-block" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting ? t('accountUi.sending') : t('auth.send_reset_link')}
          </button>
        </form>

        <p className="ac-card-foot small">
          {t('accountUi.remember_password')} <Link to="/login" className="link link-pumpkin">{t('auth.sign_in')}</Link>
        </p>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
