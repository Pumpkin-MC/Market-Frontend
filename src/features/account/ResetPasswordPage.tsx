import SEO from '../../components/SEO';
import { Trans, useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import api from '../../lib/api';
import { formErrorText, type FormError } from './formError';
import '../../styles/account.css';
import { apiErrorDetail } from '../../lib/errors';

const ResetPasswordPage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<FormError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!token) {
      setError({ key: 'accountUi.reset_invalid' });
      return;
    }

    if (password.length < 8) {
      setError({ key: 'accountUi.password_length' });
      return;
    }

    if (password !== confirmPassword) {
      setError({ key: 'accountUi.mismatch' });
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, new_password: password });
      alert(t('accountUi.password_reset'));
      navigate('/login');
    } catch (err) {
      setError({ key: 'common.error', detail: apiErrorDetail(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="ac-auth">
        <SEO title={t('auth.reset_password_title')} />
        <div className="panel panel-fg ac-card">
          <div className="ac-card-head">
            <span className="ac-badge ac-badge-danger"><AlertCircle /></span>
            <h1 className="h1"><Trans i18nKey="accountUi.invalid_link" components={{ accent: <span className="mark ac-mark-danger" /> }} /></h1>
            <p className="small">{t('accountUi.reset_expired')}</p>
          </div>
          <Link to="/forgot-password" className="button button-primary button-block">{t('accountUi.request_reset')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="ac-auth">
      <SEO title={t('auth.reset_password_title')} />
      <div className="panel panel-fg ac-card">
        <div className="ac-card-head">
          <h1 className="h1"><Trans i18nKey="accountUi.set_password" components={{ accent: <span className="mark" /> }} /></h1>
          <p className="small">{t('accountUi.reset_hint')}</p>
        </div>

        <form className="stack" onSubmit={handleSubmit}>
          {error && (
            <div className="notice notice-danger ac-alert" role="alert">
              <span className="mark-box mark-box-danger"><AlertCircle /></span>
              <p className="notice-text">{formErrorText(error, t)}</p>
            </div>
          )}

          <label className="field" htmlFor="password">
            <span className="field-label">{t('profile.security.new_password')}</span>
            <span className="control">
              <input
                id="password"
                name="password"
                className="input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                disabled={isSubmitting}
              />
            </span>
          </label>

          <label className="field" htmlFor="confirmPassword">
            <span className="field-label">{t('profile.security.confirm_password')}</span>
            <span className="control">
              <input
                id="confirmPassword"
                name="confirmPassword"
                className="input"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                disabled={isSubmitting}
              />
            </span>
          </label>

          <button className="button button-primary button-lg button-block" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting ? t('accountUi.updating') : t('accountUi.update_password')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
