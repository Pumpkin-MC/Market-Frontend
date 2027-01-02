import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import type { ParseKeys } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Cpu,
  GitFork,
  Key,
  Server,
  ShieldCheck,
} from 'lucide-react';
import api from '../../lib/api';
import SEO from '../../components/SEO';
import '../../styles/account.css';

interface ServerLinkPreview {
  code: string;
  serverName: string;
  serverPublicKey: string;
  serverType: string;
  serverVersion: string;
  minecraftVersion: string | null;
  os: string | null;
  arch: string | null;
  expiresAt: string;
  alreadyLinkedToYou: boolean;
  alreadyLinkedToOther: boolean;
}

function linkError(error: unknown): ParseKeys {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 401 || status === 403) return 'accountUi.web_session';
  if (status === 400 || status === 404) return 'serversUi.invalidCode';
  return 'serversUi.linkFailed';
}

const LinkServerPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const urlCode = searchParams.get('code') || '';
  const [manualCode, setManualCode] = useState(urlCode);
  const [preview, setPreview] = useState<ServerLinkPreview | null>(null);
  const [editedName, setEditedName] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(Boolean(urlCode.trim()));
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<ParseKeys | null>(null);

  const [prevUrlCode, setPrevUrlCode] = useState(urlCode);
  if (prevUrlCode !== urlCode) {
    setPrevUrlCode(urlCode);
    setErrorKey(null);
    if (!urlCode.trim()) {
      setPreview(null);
      setLoadingPreview(false);
    }
  }

  useEffect(() => {
    if (!urlCode.trim()) {
      return;
    }

    let cancelled = false;
    const loadPreview = async () => {
      setLoadingPreview(true);
      try {
        const res = await api.get(`/user/servers/link/${encodeURIComponent(urlCode.trim())}`);
        if (cancelled) return;
        setPreview(res.data);
        setEditedName(null);
      } catch (error) {
        if (cancelled) return;
        setPreview(null);
        setErrorKey(linkError(error));
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [urlCode]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (!cleaned) return;
    setSearchParams({ code: cleaned });
  };

  const isVine = preview?.serverType === 'vine';
  const displayName = editedName ?? (preview?.serverName || (isVine ? t('serversUi.vineProxy') : t('serversUi.pumpkinServer')));
  const errorMessage = errorKey && t(errorKey);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    setSubmitting(true);
    setErrorKey(null);
    try {
      const res = await api.post('/user/servers/link/confirm', {
        code: preview.code,
        displayName: displayName.trim() || preview.serverName,
      });
      navigate(`/settings?tab=servers&server=${res.data.serverId}`, { replace: true });
    } catch (error) {
      setErrorKey(linkError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const shortKey = preview
    ? `${preview.serverPublicKey.slice(0, 12)}…${preview.serverPublicKey.slice(-8)}`
    : '';

  return (
    <div className="ac-auth">
      <SEO
        title={isVine ? t('serversUi.linkVine') : t('serversUi.linkServer')}
        description={t('serversUi.linkSeo')}
      />
      <div className="panel panel-fg ac-card" style={{ maxWidth: '34rem' }}>
        <div className="ac-card-head">
          <span className={`ac-badge ${isVine ? 'ac-badge-vine' : ''}`}>
            {isVine ? <GitFork /> : <Server />}
          </span>
          <h1 className="h1">
            {t('serversUi.link')} <span className="mark">{isVine ? t('serversUi.vineProxy') : t('serversUi.server')}</span>
          </h1>
          <p className="small">
            {isVine
              ? t('serversUi.linkVineHint')
              : t('serversUi.linkServerHint')}
          </p>
        </div>

        {loadingPreview ? (
          <div className="stack" style={{ alignItems: 'center', padding: '1.5rem 0' }}>
            <span className="loading" />
            <p className="small">{t('serversUi.verifying')}</p>
          </div>
        ) : !preview ? (
          <form className="stack" onSubmit={handleLookupSubmit}>
            {errorMessage && (
              <div className="notice notice-danger ac-alert" role="alert">
                <span className="mark-box mark-box-danger">
                  <AlertCircle />
                </span>
                <p className="notice-text">{errorMessage}</p>
              </div>
            )}

            <div className="panel" style={{ padding: '0.875rem 1rem' }}>
              <p className="small" style={{ margin: 0 }}>
                <Trans i18nKey="serversUi.codeHelp" components={{ code: <code /> }} />
              </p>
            </div>

            <label className="field" htmlFor="serverLinkCode">
              <span className="field-label">{t('serversUi.code')}</span>
              <span className="control">
                <input
                  id="serverLinkCode"
                  className="input ac-code ac-code-sm"
                  type="text"
                  placeholder="ABCD-EF23"
                  maxLength={12}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  autoFocus
                  required
                />
              </span>
            </label>

            <button type="submit" className="button button-primary button-lg button-block">
              {t('serversUi.verifyCode')}
            </button>

            <p className="ac-card-foot small">
              <Link to="/settings?tab=servers" className="link">
                {t('serversUi.backToMine')}
              </Link>
            </p>
          </form>
        ) : (
          <form className="stack" onSubmit={handleConfirm}>
            {errorMessage && (
              <div className="notice notice-danger ac-alert" role="alert">
                <span className="mark-box mark-box-danger">
                  <AlertCircle />
                </span>
                <p className="notice-text">{errorMessage}</p>
              </div>
            )}

            <div className="notice notice-success ac-alert">
              <span className="mark-box mark-box-success">
                <ShieldCheck />
              </span>
              <p className="notice-text">
                <Trans
                  i18nKey="serversUi.proof"
                  values={{ key: shortKey, file: isVine ? '.vine/identity.key' : '.pumpkin/identity.key' }}
                  components={{ strong: <strong />, code: <code /> }}
                />
              </p>
            </div>

            {preview.alreadyLinkedToOther && (
              <div className="notice ac-alert">
                <span className="mark-box">
                  <AlertCircle />
                </span>
                <p className="notice-text">
                  {t('serversUi.transferWarning', { node: isVine ? t('serversUi.proxy') : t('serversUi.serverNoun') })}
                </p>
              </div>
            )}

            <div className="panel" style={{ padding: '1rem' }}>
              <div className="stack" style={{ gap: '0.5rem' }}>
                <div className="row small">
                  <span className="muted">
                    {isVine ? (
                      <GitFork size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                    ) : (
                      <Server size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                    )}
                    {t('serversUi.software')}
                  </span>
                  <span className="spacer" />
                  <span className="row" style={{ gap: '0.4rem', alignItems: 'center' }}>
                    {isVine && <span className="sticker sticker-sm ac-sticker-vine">{t('serversUi.proxyBadge')}</span>}
                    <strong>
                      {isVine ? 'Vine' : 'Pumpkin'} {preview.serverVersion}
                      {preview.minecraftVersion ? ` (MC ${preview.minecraftVersion})` : ''}
                    </strong>
                  </span>
                </div>
                {(preview.os || preview.arch) && (
                  <div className="row small">
                    <span className="muted">
                      <Cpu size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                      {t('serversUi.platform')}
                    </span>
                    <span className="spacer" />
                    <span>{[preview.os, preview.arch].filter(Boolean).join(' • ')}</span>
                  </div>
                )}
                <div className="row small">
                  <span className="muted">
                    <Key size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                    {t('serversUi.identityKey')}
                  </span>
                  <span className="spacer" />
                  <code>{shortKey}</code>
                </div>
              </div>
            </div>

            <label className="field" htmlFor="displayName">
              <span className="field-label">{t('serversUi.displayName')}</span>
              <span className="control">
                <input
                  id="displayName"
                  className="input"
                  type="text"
                  maxLength={64}
                  value={displayName}
                  onChange={(e) => setEditedName(e.target.value)}
                  placeholder={isVine ? t('serversUi.vineExample') : t('serversUi.serverExample')}
                  required
                />
              </span>
              <span className="field-hint">
                {isVine
                  ? t('serversUi.vineNameHint')
                  : t('serversUi.serverNameHint')}
              </span>
            </label>

            <button
              type="submit"
              className="button button-primary button-lg button-block"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? (
                isVine ? t('serversUi.linkingVine') : t('serversUi.linkingServer')
              ) : (
                <>
                  <Check />
                  <span>
                    {preview.alreadyLinkedToYou
                      ? isVine
                        ? t('serversUi.updateVine')
                        : t('serversUi.updateServer')
                      : isVine
                        ? t('serversUi.confirmVine')
                        : t('serversUi.confirmServer')}
                  </span>
                </>
              )}
            </button>

            <p className="ac-card-foot small">
              <Link to="/settings?tab=servers" className="link">
                {t('common.cancel')}
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default LinkServerPage;
