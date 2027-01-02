import SEO from '../../components/SEO';
import { isAxiosError } from 'axios';
import type { ParseKeys } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../../app/useAuth';
import { exchangeSsoTicket, getSsoAuthorizeUrl } from '../../lib/domains';
import '../../styles/account.css';

const SsoCallbackPage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, refreshUser } = useAuth();
  const [exchangeError, setExchangeError] = useState<ParseKeys | null>(null);

  const code = searchParams.get('code');
  const error = code ? exchangeError : 'accountUi.missing_sso_code';
  const rawNext = searchParams.get('next') || '/';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';

  useEffect(() => {
    if (!code) return;
    const controller = new AbortController();
    const { signal } = controller;

    const exchange = async () => {
      let token: string | undefined;
      let failure: ParseKeys = 'accountUi.sso_incomplete';
      try {
        const res = await exchangeSsoTicket(code, signal);
        token = res.data?.token;
      } catch (err) {
        if (signal.aborted) return;
        const status = isAxiosError(err) ? err.response?.status : undefined;
        if (status && status >= 400 && status < 500 && status !== 401) {
          setExchangeError('common.error');
          return;
        }
        failure = status === 401 ? 'accountUi.sso_link_expired' : 'common.error';
      }

      if (signal.aborted) return;
      if (token) {
        login(token);
      } else {
        // A used code or a lost response can leave a valid session cookie in the browser.
        const session = await refreshUser();
        if (signal.aborted) return;
        if (!session) {
          setExchangeError(failure);
          return;
        }
      }
      navigate(safeNext, { replace: true });
    };

    void exchange();
    return () => controller.abort();
  }, [code, login, navigate, refreshUser, safeNext]);

  if (error) {
    return (
      <div className="ac-auth">
        <SEO title={t('nav.login')} />
        <div className="panel panel-fg ac-card" role="alert">
          <div className="ac-card-head">
            <span className="ac-badge ac-badge-danger">
              <AlertCircle />
            </span>
            <h1 className="h1">
              <Trans
                i18nKey={error === 'accountUi.sso_link_expired' ? 'accountUi.login_expired' : 'accountUi.verify_failed'}
                components={{ accent: <span className="mark ac-mark-danger" /> }}
              />
            </h1>
            <p className="small">{t(error)}</p>
          </div>
          <a
            href={getSsoAuthorizeUrl(safeNext)}
            className="button button-primary button-block"
          >
            {t('accountUi.login_again')}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="ac-auth">
      <SEO title={t('nav.login')} />
      <div className="panel panel-fg ac-card" role="status">
        <div className="ac-card-head">
          <span className="loading" />
          <h1 className="h1">{t('accountUi.signing_in')}</h1>
          <p className="small">{t('accountUi.sso_completing')}</p>
        </div>
      </div>
    </div>
  );
};

export default SsoCallbackPage;
