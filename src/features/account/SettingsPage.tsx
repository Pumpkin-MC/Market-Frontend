import type { ParseKeys } from 'i18next';
import SEO from '../../components/SEO';
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../lib/api';
import { categoryLabel } from '../../lib/categories';
import { useAuth } from '../../app/useAuth';
import { getCountryOptions, regionName } from '../../lib/regions';
import { developerNameError } from '../studio/useStudioMessage';
import DeveloperOnboardingModal from '../studio/DeveloperOnboardingModal';
import { IS_ACCOUNTS_SURFACE, getMarketUrl } from '../../lib/domains';
import { LANGUAGE_OPTIONS, languageTag, parseAccountLanguage, resolveLanguage } from '../../lib/languages';
import { getPluginUrl } from '../../lib/url';
import { apiErrorDetail, apiErrorStatus, errorName } from '../../lib/errors';
import { openCookiePreferencesModal } from '../../lib/consent';
import { startRegistration } from '@simplewebauthn/browser';
import { RecoveryCodesModal } from './RecoveryCodesModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { LinkedServersSection } from './LinkedServersSection';
import { BankPayoutSection } from './BankPayoutSection';
import {
  User, Mail, Lock, Shield, CreditCard,
  BookOpen, AlertTriangle, LogOut,
  AlertCircle, Eye, EyeOff, ChevronRight, Bell,
  Smartphone, Key, Trash2, Code, Sparkles, Building2,
  ShieldCheck, Download, Sliders, Package, Laptop, Tablet,
  Fingerprint, Plus, ShieldAlert, RefreshCw, Copy, Check, Terminal,
  Cloud, Pencil, X, Camera, Upload, Server
} from 'lucide-react';
import { getDevicePasskeyName, sessionLabel } from '../../lib/deviceInfo';
import { validateAndSanitizeImage, type ValidationError } from '../../lib/fileValidation';
import { Select } from '../../components/Select';
import '../../styles/account.css';

interface LibraryEntry {
  plugin_id:    number;
  public_id?:   string;
  name:         string;
  category:     string | null;
  preview_path: string | null;
  dev_name:     string;
  amount_cents: number;
  purchased_at: string;
  is_preorder?: boolean;
}

interface DeveloperProfile {
  id?: number;
  user_id?: number;
  entity_type?: string;
  display_name: string;
  legal_name?: string | null;
  street_address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  vat_id?: string | null;
  publishing_intent?: string | null;
  support_email?: string | null;
  website_url?: string | null;
  github_url?: string | null;
  country?: string | null;
  stripe_account_id?: string | null;
  stripe_ready?: boolean | null;
  avatar_path?: string | null;
  avatar_url?: string | null;
}

interface UserSession {
  id: string;
  device_name: string;
  device_type: string;
  os?: string | null;
  browser?: string | null;
  ip_address?: string | null;
  country?: string | null;
  is_current: boolean;
  last_active_at: string;
  created_at: string;
}

interface Passkey {
  id: number;
  name: string;
  createdAt?: string | null;
  lastUsedAt?: string | null;
  synced: boolean;
  transports?: string[];
}

// Local validation result for a developer name, or null when it needs a server availability check.
function localDevNameCheck(
  trimmed: string,
  devProfile: DeveloperProfile | null,
): { error: ParseKeys | null; available: boolean | null } | null {
  if (!trimmed || (devProfile && trimmed.toLowerCase() === (devProfile.display_name || '').toLowerCase())) {
    return { error: null, available: null };
  }
  if (trimmed.length < 2) return { error: 'accountUi.dev_name_short', available: false };
  if (trimmed.length > 50) return { error: 'accountUi.dev_name_long', available: false };
  return null;
}

type Tab = 'account' | 'security' | 'servers' | 'api_keys' | 'developer' | 'notifications' | 'library' | 'privacy' | 'danger';

const NAV = [
  { key: 'account',       label: 'accountUi.account',              icon: User           },
  { key: 'security',      label: 'accountUi.security',             icon: Shield         },
  { key: 'servers',       label: 'accountUi.your_servers',         icon: Server         },
  { key: 'api_keys',      label: 'accountUi.api_keys',             icon: Key            },
  { key: 'developer',     label: 'accountUi.developer_profile',    icon: Code           },
  { key: 'notifications', label: 'accountUi.notifications',        icon: Bell           },
  { key: 'library',       label: 'accountUi.library',              icon: BookOpen       },
  { key: 'privacy',       label: 'accountUi.privacy_data',         icon: ShieldCheck    },
  { key: 'danger',        label: 'developer.dashboard.danger_zone', icon: AlertTriangle  },
] as const satisfies { key: Tab; label: string; icon: React.FC<{ size?: number }> }[];

interface SettingsCardProps {
  title?: string;
  description?: string;
  icon?: React.FC<{ size?: number }>;
  children: React.ReactNode;
}

const SettingsCard: React.FC<SettingsCardProps> = ({ title, description, icon: Icon, children }) => (
  <section className="panel">
    {(title || Icon) && (
      <header className="panel-head ac-panel-head">
        {Icon && <span className="ac-icon"><Icon /></span>}
        <div>
          {title && <h3 className="h3">{title}</h3>}
          {description && <p className="small">{description}</p>}
        </div>
      </header>
    )}
    <div className="panel-body stack">{children}</div>
  </section>
);

interface FieldProps {
  label: string;
  hint?: string;
  children: React.ReactNode;
}

const Field: React.FC<FieldProps> = ({ label, hint, children }) => (
  <label className="field">
    <span className="field-label">{label}</span>
    {children}
    {hint && <span className="field-hint">{hint}</span>}
  </label>
);

interface SaveBtnProps {
  isSaving?: boolean;
  disabled?: boolean;
  label: string;
}

const SaveBtn: React.FC<SaveBtnProps> = ({ isSaving = false, disabled = false, label }) => {
  const { t } = useTranslation();
  return (
    <button type="submit" className="button button-primary" disabled={isSaving || disabled} aria-busy={isSaving}>
      {isSaving ? t('studio.listing.saving') : label}
    </button>
  );
};

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  desc?: string;
}

const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, desc }) => (
  <label className="choice ac-toggle-row">
    <span>
      {label}
      {desc && <span className="small">{desc}</span>}
    </span>
    <input
      type="checkbox"
      role="switch"
      className="toggle"
      checked={checked}
      onChange={e => onChange(e.target.checked)}
    />
  </label>
);

interface PwInputProps {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  autoComplete?: string;
  id?: string;
  name?: string;
}

const PwInput: React.FC<PwInputProps> = ({ placeholder, value, onChange, show, onToggle, autoComplete, id, name }) => {
  const { t } = useTranslation();
  return (
    <span className="control">
      <input
        id={id}
        name={name}
        type={show ? 'text' : 'password'}
        className="input"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
      />
      <button type="button" className="ac-eye" onClick={onToggle} tabIndex={-1} aria-label={show ? t('accountUi.hide_password') : t('accountUi.show_password')}>
        {show ? <EyeOff /> : <Eye />}
      </button>
    </span>
  );
};

const EXPIRY_OPTIONS = [
  { value: '30', label: 'accountUi.days_30' },
  { value: '90', label: 'accountUi.days_90' },
  { value: '180', label: 'accountUi.days_180' },
  { value: '365', label: 'accountUi.one_year' },
  { value: '0', label: 'accountUi.no_expiration' },
] as const;

const SectionHead: React.FC<{ lead: React.ReactNode; rest: string; sub?: string; children?: React.ReactNode }> = ({ lead, rest, sub, children }) => (
  <header className="ac-section-head">
    <h2 className="h1"><span className="mark">{lead}</span> {rest}{children}</h2>
    {sub && <p className="small">{sub}</p>}
  </header>
);

export type SettingsMessage = ParseKeys | ValidationError;

const SettingsPage = () => {
  const { user, login, logout, refreshUser } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate  = useNavigate();
  const location  = useLocation();

  const countryOptions = React.useMemo(() => [
    { value: '', label: t('accountUi.select_country') },
    ...getCountryOptions(i18n.language),
  ], [i18n.language, t]);

  const [activeTab, setActiveTab] = useState<Tab>('account');

  // Re-sync the active tab from ?tab= on every navigation.
  const [syncedLocation, setSyncedLocation] = useState<typeof location | null>(null);
  if (syncedLocation !== location) {
    setSyncedLocation(location);
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab') as Tab | null;
    if (tab && NAV.some(n => n.key === tab)) setActiveTab(tab);
    else setActiveTab('account');
  }

  const [formData, setFormData] = useState({
    username: '', email: '', country: '', language: '',
    password: '', disable2faPassword: '',
  });
  const [show2faPw, setShow2faPw]           = useState(false);

  const [toast, setToast] = useState<{ message: SettingsMessage; type: 'success' | 'error' } | null>(null);
  const [isStripeLoading, setIsStripeLoading] = useState(false);
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  const [library, setLibrary]           = useState<LibraryEntry[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState(false);

  const [is2faEnabled, setIs2faEnabled] = useState(false);
  const [setup2faData, setSetup2faData] = useState<{ uri: string; secret: string } | null>(null);
  const [verify2faCode, setVerify2faCode] = useState('');

  const [notifPrefs, setNotifPrefs] = useState({
    purchaseEmail: true,
    reviewEmail: true,
    updateEmail: false,
    marketingEmail: false,
  });

  const savedLanguage = parseAccountLanguage(user?.preferred_language) ?? resolveLanguage(i18n.language);
  const { id, username, email, country, totp_enabled: totpEnabled } = user ?? {};

  useEffect(() => { refreshUser?.(); }, [refreshUser]);

  const [syncedUser, setSyncedUser] = useState<{ id?: number; username?: string; email?: string; country?: string | null; totpEnabled?: boolean | null } | null>(null);
  if (
    !syncedUser ||
    syncedUser.id !== id ||
    syncedUser.username !== username ||
    syncedUser.email !== email ||
    syncedUser.country !== country ||
    syncedUser.totpEnabled !== totpEnabled
  ) {
    setSyncedUser({ id, username, email, country, totpEnabled });
    if (id != null) {
      setFormData(prev => ({ ...prev, username: username || '', email: email || '', country: country || '' }));
      setIs2faEnabled(totpEnabled || false);
    }
  }

  const [isDevModalOpen, setIsDevModalOpen] = useState(false);
  const [devProfile, setDevProfile] = useState<DeveloperProfile | null>(null);
  const [devProfileForm, setDevProfileForm] = useState({
    displayName: '', legalName: '', streetAddress: '', city: '', postalCode: '', vatId: '', publishingIntent: '', supportEmail: '', websiteUrl: '', githubUrl: '',
  });
  const [devNameError, setDevNameError] = useState<ParseKeys | null>(null);
  const [devNameChecking, setDevNameChecking] = useState(false);
  const [devNameAvailable, setDevNameAvailable] = useState<boolean | null>(null);

  const [devNameInput, setDevNameInput] = useState<{ displayName: string; devProfile: DeveloperProfile | null } | null>(null);
  if (!devNameInput || devNameInput.displayName !== devProfileForm.displayName || devNameInput.devProfile !== devProfile) {
    setDevNameInput({ displayName: devProfileForm.displayName, devProfile });
    const local = localDevNameCheck(devProfileForm.displayName.trim(), devProfile);
    if (local) {
      setDevNameError(local.error);
      setDevNameChecking(false);
      setDevNameAvailable(local.available);
    } else {
      setDevNameChecking(true);
    }
  }

  useEffect(() => {
    const trimmed = devProfileForm.displayName.trim();
    if (localDevNameCheck(trimmed, devProfile)) return;

    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/user/developer/check-name?name=${encodeURIComponent(trimmed)}`);
        if (res.data.available) {
          setDevNameError(null);
          setDevNameAvailable(true);
        } else {
          setDevNameError(developerNameError(res.data.message));
          setDevNameAvailable(false);
        }
      } catch {
        setDevNameError(null);
        setDevNameAvailable(null);
      } finally {
        setDevNameChecking(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [devProfileForm.displayName, devProfile]);

  useEffect(() => {
    if (activeTab === 'developer' && user?.is_developer) {
      api.get('/user/developer/profile')
        .then(res => {
          if (res.data.profile) {
            setDevProfile(res.data.profile);
            setDevProfileForm({
              displayName: res.data.profile.display_name || '',
              legalName: res.data.profile.legal_name || '',
              streetAddress: res.data.profile.street_address || '',
              city: res.data.profile.city || '',
              postalCode: res.data.profile.postal_code || '',
              vatId: res.data.profile.vat_id || '',
              publishingIntent: res.data.profile.publishing_intent || '',
              supportEmail: res.data.profile.support_email || '',
              websiteUrl: res.data.profile.website_url || '',
              githubUrl: res.data.profile.github_url || '',
            });
          }
        })
        .catch(err => console.error('Failed to load dev profile', err));
    }
  }, [activeTab, user?.is_developer]);

  const handleUpdateDevProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (devNameError || devNameChecking) {
      showToast(devNameError ?? 'studio.settings.checking_availability', 'error');
      return;
    }
    await withSaving('devProfile', async () => {
      try {
        const res = await api.put('/user/developer/profile', devProfileForm);
        setDevProfile(res.data.profile);
        showToast('accountUi.dev_updated');
      } catch {
        showToast('accountUi.dev_update_failed', 'error');
      }
    });
  };

  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingAllSessions, setRevokingAllSessions] = useState(false);

  const [passkeys, setPasskeys] = useState<Passkey[]>([]);
  const [passkeysLoading, setPasskeysLoading] = useState(false);
  const [showAddPasskeyModal, setShowAddPasskeyModal] = useState(false);
  const [newPasskeyName, setNewPasskeyName] = useState('');
  const [passkeyRegistering, setPasskeyRegistering] = useState(false);
  const [editingPasskeyId, setEditingPasskeyId] = useState<number | null>(null);
  const [editingPasskeyName, setEditingPasskeyName] = useState('');
  const [passkeyRenaming, setPasskeyRenaming] = useState(false);

  const [recoveryStatus, setRecoveryStatus] = useState<{ remaining: number; total: number; hasCodes: boolean } | null>(null);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [showRegenModal, setShowRegenModal] = useState(false);
  const [regenPassword, setRegenPassword] = useState('');
  const [regenLoading, setRegenLoading] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [showCodesModal, setShowCodesModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [verify2faError, setVerify2faError] = useState(false);
  const [verify2faLoading, setVerify2faLoading] = useState(false);

  interface ApiKey {
    id: number;
    name: string;
    keyPrefix: string;
    scopes: string[];
    lastUsedAt: string | null;
    expiresAt: string | null;
    createdAt: string;
    isRevoked: boolean;
  }

  const API_KEY_SCOPES = {
    PLUGINS_READ: 'plugins:read',
    PLUGINS_DOWNLOAD: 'plugins:download',
    PLUGINS_CREATE: 'plugins:create',
    PLUGINS_UPDATE: 'plugins:update',
    PLUGINS_VERSIONS_UPLOAD: 'plugins:versions:upload',
    PLUGINS_MEDIA_UPLOAD: 'plugins:media:upload',
    PLUGINS_PUBLISH: 'plugins:publish',
    PLUGINS_DELETE: 'plugins:delete',

    LICENSES_READ: 'licenses:read',
    LICENSES_CREATE: 'licenses:create',
    LICENSES_REVOKE: 'licenses:revoke',
    LICENSES_DELETE: 'licenses:delete',

    COUPONS_READ: 'coupons:read',
    COUPONS_WRITE: 'coupons:write',

    REVIEWS_READ: 'reviews:read',
    REVIEWS_REPLY: 'reviews:reply',

    ANALYTICS_READ: 'analytics:read',
    TELEMETRY_READ: 'telemetry:read',
  } as const;

  type ApiKeyScope = (typeof API_KEY_SCOPES)[keyof typeof API_KEY_SCOPES];

  interface ScopeItem {
    key: ApiKeyScope;
    name: string;
    description: string;
    devOnly?: boolean;
  }

  interface ScopeCategory {
    id: string;
    name: string;
    description: string;
    scopes: ScopeItem[];
  }

  const SCOPE_CATEGORIES: ScopeCategory[] = [
    {
      id: 'plugins',
      name: t('nav.plugins'),
      description: t('accountUi.scope_plugins'),
      scopes: [
        {
          key: API_KEY_SCOPES.PLUGINS_READ,
          name: t('accountUi.read_plugins'),
          description: t('accountUi.read_plugins_desc'),
        },
        {
          key: API_KEY_SCOPES.PLUGINS_DOWNLOAD,
          name: t('accountUi.download_plugins'),
          description: t('accountUi.download_plugins_desc'),
        },
        {
          key: API_KEY_SCOPES.PLUGINS_CREATE,
          name: t('accountUi.create_plugins'),
          description: t('accountUi.create_plugins_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.PLUGINS_UPDATE,
          name: t('accountUi.update_details'),
          description: t('accountUi.update_details_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.PLUGINS_VERSIONS_UPLOAD,
          name: t('accountUi.upload_versions'),
          description: t('accountUi.upload_versions_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.PLUGINS_MEDIA_UPLOAD,
          name: t('accountUi.upload_media'),
          description: t('accountUi.upload_media_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.PLUGINS_PUBLISH,
          name: t('accountUi.publish_plugins'),
          description: t('accountUi.publish_plugins_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.PLUGINS_DELETE,
          name: t('accountUi.delete_plugins'),
          description: t('accountUi.delete_plugins_desc'),
          devOnly: true,
        },
      ],
    },
    {
      id: 'licenses',
      name: t('developer.dashboard.licenses'),
      description: t('accountUi.scope_licenses'),
      scopes: [
        {
          key: API_KEY_SCOPES.LICENSES_READ,
          name: t('accountUi.view_licenses'),
          description: t('accountUi.view_licenses_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.LICENSES_CREATE,
          name: t('accountUi.issue_licenses'),
          description: t('accountUi.issue_licenses_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.LICENSES_REVOKE,
          name: t('accountUi.revoke_licenses'),
          description: t('accountUi.revoke_licenses_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.LICENSES_DELETE,
          name: t('accountUi.delete_licenses'),
          description: t('accountUi.delete_licenses_desc'),
          devOnly: true,
        },
      ],
    },
    {
      id: 'coupons',
      name: t('developer.dashboard.coupons'),
      description: t('accountUi.scope_coupons'),
      scopes: [
        {
          key: API_KEY_SCOPES.COUPONS_READ,
          name: t('accountUi.view_coupons'),
          description: t('accountUi.view_coupons_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.COUPONS_WRITE,
          name: t('accountUi.manage_coupons'),
          description: t('accountUi.manage_coupons_desc'),
          devOnly: true,
        },
      ],
    },
    {
      id: 'reviews',
      name: t('developer.dashboard.reviews'),
      description: t('accountUi.scope_reviews'),
      scopes: [
        {
          key: API_KEY_SCOPES.REVIEWS_READ,
          name: t('accountUi.view_reviews'),
          description: t('accountUi.view_reviews_desc'),
        },
        {
          key: API_KEY_SCOPES.REVIEWS_REPLY,
          name: t('accountUi.reply_reviews'),
          description: t('accountUi.reply_reviews_desc'),
          devOnly: true,
        },
      ],
    },
    {
      id: 'analytics',
      name: t('accountUi.analytics'),
      description: t('accountUi.scope_analytics'),
      scopes: [
        {
          key: API_KEY_SCOPES.ANALYTICS_READ,
          name: t('accountUi.read_analytics'),
          description: t('accountUi.read_analytics_desc'),
          devOnly: true,
        },
        {
          key: API_KEY_SCOPES.TELEMETRY_READ,
          name: t('accountUi.read_telemetry'),
          description: t('accountUi.read_telemetry_desc'),
          devOnly: true,
        },
      ],
    },
  ];

  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(false);
  const [apiKeysError, setApiKeysError] = useState<ParseKeys | null>(null);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyExpiresIn, setNewKeyExpiresIn] = useState(90);
  const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>([API_KEY_SCOPES.PLUGINS_DOWNLOAD]);
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const toggleCategory = (cat: ScopeCategory) => {
    const keys = cat.scopes.map(s => s.key);
    const allSelected = keys.every(k => selectedScopes.includes(k));
    if (allSelected) {
      setSelectedScopes(prev => prev.filter(k => !keys.includes(k)));
    } else {
      setSelectedScopes(prev => Array.from(new Set([...prev, ...keys])));
    }
  };

  const toggleScope = (key: ApiKeyScope) => {
    setSelectedScopes(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const selectAllScopes = () => {
    const allKeys = SCOPE_CATEGORIES.flatMap(c => c.scopes.map(s => s.key));
    setSelectedScopes(allKeys);
  };

  const deselectAllScopes = () => {
    setSelectedScopes([]);
  };

  const loadApiKeys = useCallback(
    () =>
      api.get('/user/api-keys')
        .then(res => { setApiKeys(res.data); })
        .catch(err => { setApiKeysError(apiErrorStatus(err) === 403 ? 'accountUi.web_session' : 'common.error'); })
        .finally(() => { setApiKeysLoading(false); }),
    [],
  );

  const fetchApiKeys = () => {
    setApiKeysLoading(true);
    setApiKeysError(null);
    return loadApiKeys();
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    if (selectedScopes.length === 0) {
      showToast('accountUi.select_scope', 'error');
      return;
    }
    setCreatingKey(true);
    try {
      const res = await api.post('/user/api-keys', {
        name: newKeyName.trim(),
        expiresInDays: newKeyExpiresIn > 0 ? newKeyExpiresIn : null,
        scopes: selectedScopes,
      });
      setCreatedRawKey(res.data.rawKey);
      setNewKeyName('');
      setNewKeyExpiresIn(90);
      setSelectedScopes([API_KEY_SCOPES.PLUGINS_DOWNLOAD]);
      await fetchApiKeys();
      showToast('accountUi.key_created');
    } catch {
      showToast('accountUi.key_create_failed', 'error');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (id: number) => {
    if (!window.confirm(t('accountUi.key_revoke_confirm'))) return;
    setRevokingKeyId(id);
    try {
      await api.delete(`/user/api-keys/${id}`);
      setApiKeys(prev => prev.filter(k => k.id !== id));
      showToast('accountUi.key_revoked');
    } catch {
      showToast('accountUi.key_revoke_failed', 'error');
    } finally {
      setRevokingKeyId(null);
    }
  };

  const handleCopyRawKey = () => {
    if (!createdRawKey) return;
    navigator.clipboard.writeText(createdRawKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const loadRecoveryStatus = useCallback(
    () =>
      api.get('/user/recovery-codes')
        .then(res => { setRecoveryStatus(res.data); })
        .catch(() => { setRecoveryStatus(null); })
        .finally(() => { setRecoveryLoading(false); }),
    [],
  );

  const fetchRecoveryStatus = () => {
    setRecoveryLoading(true);
    return loadRecoveryStatus();
  };

  const handleGenerateRecoveryCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegenLoading(true);
    try {
      const res = await api.post('/user/recovery-codes/generate', { password: regenPassword });
      setGeneratedCodes(res.data.codes || []);
      setShowRegenModal(false);
      setRegenPassword('');
      setShowCodesModal(true);
      fetchRecoveryStatus();
      showToast('accountUi.codes_generated');
    } catch {
      showToast('accountUi.codes_failed', 'error');
    } finally {
      setRegenLoading(false);
    }
  };

  const loadPasskeys = useCallback(
    () =>
      api.get('/user/passkeys')
        .then(res => { setPasskeys(Array.isArray(res.data) ? res.data : []); })
        .catch(() => { setPasskeys([]); })
        .finally(() => { setPasskeysLoading(false); }),
    [],
  );

  const fetchPasskeys = () => {
    setPasskeysLoading(true);
    return loadPasskeys();
  };

  const handleRegisterPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyRegistering(true);
    try {
      const startRes = await api.post('/user/passkey/register/start');
      const options = startRes.data?.publicKey || startRes.data;
      const credential = await startRegistration({ optionsJSON: options });
      const finishRes = await api.post('/user/passkey/register/finish', {
        name: newPasskeyName.trim() || getDevicePasskeyName(),
        credential,
      });
      if (finishRes.data.token) login(finishRes.data.token);
      showToast('accountUi.passkey_registered');
      setNewPasskeyName('');
      setShowAddPasskeyModal(false);
      fetchPasskeys();
      refreshUser?.();
    } catch (err) {
      if (errorName(err) !== 'NotAllowedError') {
        showToast('accountUi.passkey_register_failed', 'error');
      }
    } finally {
      setPasskeyRegistering(false);
    }
  };

  const handleStartRenamePasskey = (pk: Passkey) => {
    setEditingPasskeyId(pk.id);
    setEditingPasskeyName(pk.name);
  };

  const handleSaveRenamePasskey = async (id: number) => {
    const trimmed = editingPasskeyName.trim();
    if (!trimmed) return;
    setPasskeyRenaming(true);
    try {
      await api.patch(`/user/passkeys/${id}`, { name: trimmed });
      showToast('accountUi.passkey_renamed');
      setEditingPasskeyId(null);
      fetchPasskeys();
    } catch {
      showToast('accountUi.passkey_rename_failed', 'error');
    } finally {
      setPasskeyRenaming(false);
    }
  };

  const handleDeletePasskey = async (id: number) => {
    if (!window.confirm(t('accountUi.passkey_remove_confirm'))) return;
    try {
      const res = await api.delete(`/user/passkeys/${id}`);
      if (res.data.token) login(res.data.token);
      showToast('accountUi.passkey_removed');
      fetchPasskeys();
      refreshUser?.();
    } catch {
      showToast('accountUi.passkey_remove_failed', 'error');
    }
  };

  const loadSessions = useCallback(
    () =>
      api.get('/user/sessions')
        .then(res => { setSessions(Array.isArray(res.data) ? res.data : []); })
        .catch(() => { setSessions([]); })
        .finally(() => { setSessionsLoading(false); }),
    [],
  );

  const fetchSessions = () => {
    setSessionsLoading(true);
    return loadSessions();
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    try {
      await api.delete(`/user/sessions/${sessionId}`);
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      showToast('accountUi.session_revoked');
    } catch {
      showToast('accountUi.session_revoke_failed', 'error');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!window.confirm(t('accountUi.logout_confirm'))) return;
    setRevokingAllSessions(true);
    try {
      await api.post('/user/sessions/revoke-others');
      setSessions(prev => prev.filter(s => s.is_current));
      showToast('accountUi.logout_success');
    } catch {
      showToast('accountUi.logout_failed', 'error');
    } finally {
      setRevokingAllSessions(false);
    }
  };

  // Show the loading state for a tab's data synchronously when the tab is opened; the effects below fetch it.
  const [loadedTab, setLoadedTab] = useState<Tab | null>(null);
  if (loadedTab !== activeTab) {
    setLoadedTab(activeTab);
    if (activeTab === 'security') {
      setSessionsLoading(true);
      setPasskeysLoading(true);
      setRecoveryLoading(true);
    } else if (activeTab === 'api_keys') {
      setApiKeysLoading(true);
      setApiKeysError(null);
    } else if (activeTab === 'library') {
      setLibraryLoading(true);
      setLibraryError(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'security') {
      loadSessions();
      loadPasskeys();
      loadRecoveryStatus();
    } else if (activeTab === 'api_keys') {
      loadApiKeys();
    }
  }, [activeTab, loadSessions, loadPasskeys, loadRecoveryStatus, loadApiKeys]);

  useEffect(() => {
    if (activeTab !== 'library') return;
    api.get('/user/library')
      .then(res => setLibrary(Array.isArray(res.data) ? res.data : []))
      .catch(() => setLibraryError(true))
      .finally(() => setLibraryLoading(false));
  }, [activeTab]);

  const showToast = React.useCallback((message: SettingsMessage, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const withSaving = async (key: string, fn: () => Promise<void>) => {
    setSaving(s => ({ ...s, [key]: true }));
    try { await fn(); } finally { setSaving(s => ({ ...s, [key]: false })); }
  };

  const handleSaveAccountInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    await withSaving('accountInfo', async () => {
      let updatedAny = false;

      if (formData.username && formData.username !== user?.username) {
        try {
          const res = await api.post('/user/change-username', { newUsername: formData.username });
          if (res.data.token) login(res.data.token);
          updatedAny = true;
        } catch {
          showToast('accountUi.username_failed', 'error');
          return;
        }
      }

      if (formData.email && formData.email !== user?.email) {
        try {
          await api.post('/user/change-email', { newEmail: formData.email });
          updatedAny = true;
        } catch {
          showToast('accountUi.email_failed', 'error');
          return;
        }
      }

      if (formData.country && formData.country !== user?.country) {
        try {
          const res = await api.post('/user/change-country', { newCountry: formData.country });
          if (res.data.token) login(res.data.token);
          updatedAny = true;
        } catch {
          showToast('accountUi.country_failed', 'error');
          return;
        }
      }

      if (formData.language && formData.language !== savedLanguage) {
        try {
          const newLanguage = resolveLanguage(formData.language);
          const res = await api.post('/user/change-language', { newLanguage });
          if (res.data.token) login(res.data.token);
          await i18n.changeLanguage(languageTag(newLanguage));
          setFormData(prev => ({ ...prev, language: '' }));
          updatedAny = true;
        } catch {
          showToast('accountUi.language_failed', 'error');
          return;
        }
      }

      if (updatedAny) {
        showToast('accountUi.account_saved');
        refreshUser?.();
      } else {
        showToast('accountUi.no_changes');
      }
    });
  };

  const handleLogout = () => { logout(); navigate('/login'); };

  const handleConnectStripe = async () => {
    setIsStripeLoading(true);
    try {
      const res = await api.post('/stripe/onboard');
      if (res.data.url) window.location.assign(res.data.url);
    } catch (err) {
      const detail = apiErrorStatus(err) === 400 ? apiErrorDetail(err) : undefined;
      showToast(detail ? () => detail : 'accountUi.payout_setup_failed', 'error');
      setIsStripeLoading(false);
    }
  };

  const handleGoToStripe = async () => {
    setIsStripeLoading(true);
    try {
      const res = await api.get('/stripe/dashboard');
      if (res.data.url) window.location.assign(res.data.url);
    } catch {
      showToast('accountUi.payout_open_failed', 'error');
      setIsStripeLoading(false);
    }
  };

  const [isExporting, setIsExporting] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>, isDevEndpoint = false) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAvatarBusy(true);
    try {
      const validation = await validateAndSanitizeImage(file, {
        maxWidth: 512,
        maxHeight: 512,
        minWidth: 32,
        minHeight: 32,
        quality: 0.88,
      });
      if (!validation.valid || !validation.file) {
        showToast(validation.error ?? 'accountUi.invalid_image', 'error');
        return;
      }

      const fd = new FormData();
      fd.append('avatar', validation.file);
      const endpoint = isDevEndpoint ? '/user/developer/avatar' : '/user/avatar';
      const res = await api.post(endpoint, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.token) {
        login(res.data.token);
      }
      if (res.data?.profile) {
        setDevProfile(res.data.profile);
      }
      refreshUser?.();
      showToast('accountUi.avatar_updated');
    } catch {
      showToast('accountUi.avatar_upload_failed', 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAvatarRemove = async (isDevEndpoint = false) => {
    setAvatarBusy(true);
    try {
      const endpoint = isDevEndpoint ? '/user/developer/avatar' : '/user/avatar';
      const res = await api.delete(endpoint);
      if (res.data?.token) {
        login(res.data.token);
      }
      if (res.data?.profile) {
        setDevProfile(res.data.profile);
      } else if (devProfile) {
        setDevProfile({ ...devProfile, avatar_url: null, avatar_path: null });
      }
      refreshUser?.();
      showToast('accountUi.avatar_removed');
    } catch {
      showToast('accountUi.avatar_remove_failed', 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const res = await api.get('/user/export-data');
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.data, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `pumpkinmarket-data-export-${user?.username || 'user'}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('accountUi.export_downloaded');
    } catch {
      showToast('accountUi.export_error', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm(t('accountUi.delete_confirm'))) return;
    try {
      await api.delete('/user');
      logout();
      navigate('/login');
    } catch {
      showToast('accountUi.delete_error', 'error');
    }
  };

  const start2faSetup = async () => {
    try {
      const res = await api.post('/user/2fa/setup');
      setSetup2faData(res.data);
    } catch (err) {
      showToast('accountUi.otp_setup_failed', 'error');
      if (apiErrorStatus(err) === 400 && apiErrorDetail(err) === '2FA is already enabled') {
        setIs2faEnabled(true);
        refreshUser?.();
      }
    }
  };

  const confirm2faSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerify2faError(false);
    setVerify2faLoading(true);
    try {
      const res = await api.post('/user/2fa/verify', { code: verify2faCode });
      if (res.data.token) login(res.data.token);
      setIs2faEnabled(true);
      setSetup2faData(null);
      setVerify2faCode('');
      setVerify2faError(false);
      showToast('accountUi.otp_enabled');
      refreshUser?.();
    } catch {
      setVerify2faError(true);
    } finally {
      setVerify2faLoading(false);
    }
  };

  const disable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/user/2fa/disable', { password: formData.disable2faPassword });
      if (res.data.token) login(res.data.token);
      setIs2faEnabled(false);
      setFormData({ ...formData, disable2faPassword: '' });
      showToast('accountUi.otp_disabled');
      refreshUser?.();
    } catch {
      showToast('accountUi.otp_disable_failed', 'error');
    }
  };

  return (
    <div className="page ac-settings">
      <SEO title={t('sharedUi.settings')} />
      <header className="ac-settings-head">
        <h1 className="display-2"><Trans i18nKey="accountUi.settings_title" components={{ accent: <span className="mark" /> }} /></h1>
      </header>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={e => handleAvatarUpload(e, activeTab === 'developer' && Boolean(user?.is_developer))}
        style={{ display: 'none' }}
      />

      {toast && (
        <div className="toast ac-toast" data-type={toast.type} role="status">
          <span className="mark-box">
            {toast.type === 'success' ? <Check /> : <AlertCircle />}
          </span>
          {typeof toast.message === 'function' ? toast.message(t) : t(toast.message)}
        </div>
      )}

      <div className="tabs ac-tabs" role="tablist" aria-label={t('accountUi.settings')}>
        {NAV.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            data-danger={key === 'danger' || undefined}
            onClick={() => setActiveTab(key)}
          >
            <Icon size={15} />
            {t(label)}
          </button>
        ))}
        <button type="button" role="tab" aria-selected={false} onClick={handleLogout}>
          <LogOut size={15} />
          {t('nav.logout')}
        </button>
      </div>

      <div className="ac-layout">
        <aside className="ac-aside">
          <div className="ac-user">
            <button
              type="button"
              className="avatar ac-avatar-trigger"
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarBusy}
              title={t('accountUi.change_avatar')}
              aria-label={t('accountUi.change_avatar')}
            >
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user.username || ''} />
              ) : (
                user?.username?.charAt(0).toUpperCase() ?? '?'
              )}
              <span className="ac-avatar-overlay"><Camera size={14} /></span>
            </button>
            <div>
              <strong>{user?.username}</strong>
              <span className="small">{user?.email}</span>
            </div>
          </div>

          <nav className="sidenav ac-sidenav" aria-label={t('accountUi.settings')}>
            {NAV.map(({ key, label, icon: Icon }) => (
              <a
                key={key}
                href={`?tab=${key}`}
                aria-current={activeTab === key ? 'page' : undefined}
                data-danger={key === 'danger' || undefined}
                onClick={e => { e.preventDefault(); setActiveTab(key); }}
              >
                <Icon />
                {t(label)}
                {activeTab === key && <ChevronRight size={14} className="count" />}
              </a>
            ))}
          </nav>

          <div className="ac-signout">
            <button type="button" className="button button-ghost" onClick={handleLogout}>
              <LogOut />
              {t('nav.logout')}
            </button>
          </div>
        </aside>

        <div className="ac-main">

          {activeTab === 'account' && (
            <>
              <SectionHead lead={t('accountUi.account')} rest={t('accountUi.details')} />

              <SettingsCard title={t('accountUi.account_profile')} icon={User}>
                <div className="ac-avatar-row">
                  <span className="avatar avatar-xl">
                    {user?.avatar_url ? (
                      <img src={user.avatar_url} alt={user.username || ''} />
                    ) : (
                      user?.username?.charAt(0).toUpperCase() ?? '?'
                    )}
                  </span>
                  <div className="stack ac-tight">
                    <span className="field-label">{t('accountUi.avatar')}</span>
                    <span className="field-hint">{t('accountUi.avatar_requirements')}</span>
                    <div className="row" style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="button button-sm"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarBusy}
                      >
                        <Upload size={14} />
                        {avatarBusy ? t('studio.onboarding.uploading') : user?.avatar_url ? t('studio.onboarding.change_picture') : t('studio.onboarding.upload_picture')}
                      </button>
                      {user?.avatar_url && (
                        <button
                          type="button"
                          className="button button-ghost button-sm"
                          onClick={() => handleAvatarRemove(false)}
                          disabled={avatarBusy}
                        >
                          <Trash2 size={14} />
                          {t('studio.onboarding.remove_picture')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <form className="stack" onSubmit={handleSaveAccountInfo}>
                  <div className="fields ac-fields-2">
                    <Field label={t('auth.username')}>
                      <span className="control">
                        <input
                          id="accountUsername"
                          name="username"
                          className="input"
                          type="text"
                          value={formData.username}
                          onChange={e => setFormData({ ...formData, username: e.target.value })}
                          placeholder={t('accountUi.your_username')}
                          autoComplete="username"
                          required
                        />
                      </span>
                    </Field>

                    <Field label={t('auth.email')}>
                      <span className="control">
                        <input
                          id="accountEmail"
                          name="email"
                          className="input"
                          type="email"
                          value={formData.email}
                          onChange={e => setFormData({ ...formData, email: e.target.value })}
                          placeholder="your@email.com"
                          autoComplete="email"
                          required
                        />
                      </span>
                    </Field>

                    <Field label={t('accountUi.country')}>
                      <Select
                        options={countryOptions}
                        value={formData.country}
                        onChange={v => setFormData({ ...formData, country: v })}
                        placeholder={t('accountUi.select_country')}
                      />
                      <input
                        className="ac-required"
                        name="country"
                        value={formData.country}
                        onChange={() => {}}
                        tabIndex={-1}
                        aria-hidden="true"
                        required
                      />
                    </Field>

                    <Field label={t('accountUi.preferred_language')}>
                      <Select
                        options={LANGUAGE_OPTIONS}
                        value={formData.language || savedLanguage}
                        onChange={v => setFormData({ ...formData, language: v })}
                      />
                    </Field>
                  </div>

                  <div className="row">
                    <SaveBtn isSaving={saving['accountInfo']} label={t('accountUi.save_changes')} />
                  </div>
                </form>
              </SettingsCard>
            </>
          )}

          {activeTab === 'security' && (
            <>
              <SectionHead lead={t('accountUi.security')} rest={t('accountUi.settings')} sub={t('accountUi.security_desc')} />

              <SettingsCard title={t('auth.password')} description={t('accountUi.password_suggestion')} icon={Key}>
                <div className="ac-split">
                  <p className="small">
                    {t('accountUi.change_password_desc')}
                  </p>
                  <button
                    type="button"
                    className="button button-sm"
                    onClick={() => setShowChangePasswordModal(true)}
                  >
                    <Key /> {t('profile.security.change_password')}
                  </button>
                </div>
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.passkeys')}
                icon={Fingerprint}
                description={t('accountUi.passkeys_desc')}
              >
                <div className="ac-split">
                  <p className="small">
                    {t('accountUi.passkeys_phishing')}
                  </p>
                  <button
                    type="button"
                    className="button button-primary button-sm"
                    onClick={() => {
                      setNewPasskeyName(getDevicePasskeyName());
                      setShowAddPasskeyModal(true);
                    }}
                  >
                    <Plus /> {t('accountUi.add_passkey')}
                  </button>
                </div>

                {showAddPasskeyModal && (
                  <form className="ac-inset" onSubmit={handleRegisterPasskey}>
                    <p className="h3">{t('accountUi.new_passkey')}</p>
                    <Field label={t('accountUi.passkey_name')} hint={t('accountUi.passkey_name_hint')}>
                      <span className="control">
                        <input
                          type="text"
                          className="input"
                          placeholder={getDevicePasskeyName()}
                          value={newPasskeyName}
                          onChange={e => setNewPasskeyName(e.target.value)}
                          autoFocus
                        />
                      </span>
                    </Field>
                    <div className="row">
                      <button
                        type="submit"
                        className="button button-primary"
                        disabled={passkeyRegistering}
                        aria-busy={passkeyRegistering}
                      >
                        <Fingerprint /> {passkeyRegistering ? t('accountUi.prompting_device') : t('accountUi.use_biometrics')}
                      </button>
                      <button
                        type="button"
                        className="button button-ghost"
                        onClick={() => { setShowAddPasskeyModal(false); setNewPasskeyName(''); }}
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </form>
                )}

                {passkeysLoading ? (
                  <p className="small">{t('accountUi.loading_passkeys')}</p>
                ) : passkeys.length === 0 ? (
                  <p className="status">
                    <span className="mark-box mark-box-warning"><AlertCircle /></span>
                    <span>{t('accountUi.no_passkeys')}</span>
                  </p>
                ) : (
                  <div className="ac-list">
                    {passkeys.map(pk => (
                      <div key={pk.id} className="ac-item">
                        <span className="ac-icon ac-icon-success"><Fingerprint /></span>
                        <div className="ac-item-main">
                          {editingPasskeyId === pk.id ? (
                            <div className="ac-rename">
                              <span className="control">
                                <input
                                  type="text"
                                  className="input"
                                  value={editingPasskeyName}
                                  onChange={e => setEditingPasskeyName(e.target.value)}
                                  disabled={passkeyRenaming}
                                  autoFocus
                                  aria-label={t('accountUi.rename_passkey')}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') handleSaveRenamePasskey(pk.id);
                                    if (e.key === 'Escape') setEditingPasskeyId(null);
                                  }}
                                />
                              </span>
                              <button
                                type="button"
                                className="ac-icon-btn"
                                onClick={() => handleSaveRenamePasskey(pk.id)}
                                disabled={passkeyRenaming}
                                title={t('accountUi.save_name')}
                                aria-label={t('accountUi.save_name')}
                              >
                                <Check />
                              </button>
                              <button
                                type="button"
                                className="ac-icon-btn"
                                onClick={() => setEditingPasskeyId(null)}
                                disabled={passkeyRenaming}
                                title={t('common.cancel')}
                                aria-label={t('common.cancel')}
                              >
                                <X />
                              </button>
                            </div>
                          ) : (
                            <div className="ac-item-title">
                              {pk.name}
                              <button
                                type="button"
                                className="ac-icon-btn"
                                onClick={() => handleStartRenamePasskey(pk)}
                                title={t('accountUi.rename_passkey')}
                                aria-label={t('accountUi.rename_passkey')}
                              >
                                <Pencil />
                              </button>
                              {pk.synced !== false ? (
                                <span className="tag tag-info"><Cloud /> {t('accountUi.synced')}</span>
                              ) : (
                                <span className="tag tag-fg"><Key /> {t('accountUi.hardware_key')}</span>
                              )}
                            </div>
                          )}
                          <div className="ac-meta">
                            <span>{pk.createdAt ? t('accountUi.passkey_added', { date: new Date(pk.createdAt).toLocaleDateString(i18n.language) }) : t('accountUi.added_recently')}</span>
                            {pk.lastUsedAt && <span>{t('accountUi.last_used', { date: new Date(pk.lastUsedAt).toLocaleDateString(i18n.language) })}</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="button button-ghost button-sm button-icon"
                          onClick={() => handleDeletePasskey(pk.id)}
                          title={t('accountUi.delete_passkey')}
                          aria-label={t('accountUi.delete_passkey')}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </SettingsCard>

              <SettingsCard title={t('auth.two_factor_title')} icon={Smartphone}
                description={t('accountUi.otp_desc')}>
                {is2faEnabled ? (
                  <>
                    <p className="status">
                      <span className="mark-box mark-box-success"><Check /></span>
                      <span>{t('profile.security.tfa_enabled')}</span>
                    </p>
                    {user?.role === 'admin' || user?.role === 'moderator' || user?.role === 'reviewer' ? (
                      <p className="status">
                        <span className="mark-box mark-box-warning"><Shield /></span>
                        <span>
                          {t('studio.settings.staff_mfa_required', {
                            role: user.role === 'admin' ? t('staff.roles.admin', 'Administrator') : user.role === 'moderator' ? t('staff.roles.moderator', 'Moderator') : t('staff.roles.reviewer', 'Reviewer'),
                            defaultValue: 'Staff members ({{role}}) are required to keep 2FA enabled for platform security.',
                          })}
                        </span>
                      </p>
                    ) : (
                      <form className="stack" onSubmit={disable2fa}>
                        <Field label={t('accountUi.otp_disable_confirm')}>
                          <PwInput
                            id="disable2faPassword"
                            name="disable2faPassword"
                            placeholder={t('accountUi.your_current_password')}
                            value={formData.disable2faPassword}
                            onChange={v => setFormData({ ...formData, disable2faPassword: v })}
                            show={show2faPw}
                            onToggle={() => setShow2faPw(s => !s)}
                            autoComplete="current-password"
                          />
                        </Field>
                        <div className="row">
                          <button type="submit" className="button button-danger">
                            {t('profile.security.disable_tfa')}
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                ) : !setup2faData ? (
                  <>
                    <p className="status">
                      <span className="mark-box mark-box-warning"><AlertCircle /></span>
                      <span>{t('profile.security.tfa_disabled')}</span>
                    </p>
                    <div className="row">
                      <button className="button button-primary" onClick={start2faSetup}>
                        {t('accountUi.setup_otp')}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="ac-step"><span className="mark-box ac-num">1</span> {t('accountUi.scan_qr')}</p>
                    <div className="ac-qr">
                      <QRCodeSVG value={setup2faData.uri} size={140} />
                    </div>
                    <div className="field">
                      <span className="field-hint">{t('accountUi.manual_code')}</span>
                      <div className="ac-secret"><code>{setup2faData.secret}</code></div>
                    </div>
                    <p className="ac-step"><span className="mark-box ac-num">2</span> {t('auth.two_factor_prompt')}</p>
                    <form className="ac-verify" onSubmit={confirm2faSetup}>
                      <span className="control">
                        <input
                          type="text"
                          id="verify2faCode"
                          name="code"
                          className="input ac-code"
                          placeholder="000 000"
                          maxLength={8}
                          value={verify2faCode}
                          onChange={e => {
                            setVerify2faError(false);
                            setVerify2faCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          }}
                          autoComplete="one-time-code"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          required
                          autoFocus
                          aria-label={t('accountUi.auth_code')}
                          aria-invalid={verify2faError ? true : undefined}
                        />
                      </span>
                      <button
                        type="submit"
                        className={`button ${verify2faError ? 'button-danger' : 'button-primary'}`}
                        disabled={verify2faLoading}
                        aria-busy={verify2faLoading}
                      >
                        {verify2faLoading ? (
                          t('accountUi.verifying_code')
                        ) : verify2faError ? (
                          <>
                            <AlertCircle /> {t('accountUi.invalid_otp')} — {t('accountUi.try_again')}
                          </>
                        ) : (
                          t('accountUi.verify_enable')
                        )}
                      </button>
                    </form>
                  </>
                )}
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.recovery_codes')}
                icon={ShieldAlert}
                description={t('accountUi.recovery_hint')}
              >
                {recoveryLoading ? (
                  <p className="small">{t('accountUi.loading_codes')}</p>
                ) : (
                  <div className="ac-split">
                    <p className="small">
                      {recoveryStatus?.hasCodes ? (
                        <span><Trans i18nKey="accountUi.codes_remaining" values={{ remaining: recoveryStatus.remaining, total: recoveryStatus.total }} components={{ left: <strong className="pumpkin" />, total: <strong /> }} /></span>
                      ) : (
                        <span>{t('accountUi.no_codes')}</span>
                      )}
                    </p>
                    <button
                      type="button"
                      className="button button-sm"
                      onClick={() => setShowRegenModal(true)}
                    >
                      <RefreshCw /> {recoveryStatus?.hasCodes ? t('accountUi.regenerate_codes') : t('accountUi.generate_codes')}
                    </button>
                  </div>
                )}

                {showRegenModal && (
                  <form className="ac-inset" onSubmit={handleGenerateRecoveryCodes}>
                    <div className="stack ac-tight">
                      <p className="h3">{t('accountUi.confirm_generate_codes')}</p>
                      <p className="small">
                        {t('accountUi.invalidate_codes')}
                      </p>
                    </div>
                    <Field label={t('profile.security.current_password')}>
                      <span className="control">
                        <input
                          type="password"
                          className="input"
                          placeholder="••••••••"
                          value={regenPassword}
                          onChange={e => setRegenPassword(e.target.value)}
                          autoFocus
                          required
                        />
                      </span>
                    </Field>
                    <div className="row">
                      <button
                        type="submit"
                        className="button button-primary"
                        disabled={regenLoading}
                        aria-busy={regenLoading}
                      >
                        {regenLoading ? t('accountUi.generating') : t('accountUi.generate_ten')}
                      </button>
                      <button
                        type="button"
                        className="button button-ghost"
                        onClick={() => { setShowRegenModal(false); setRegenPassword(''); }}
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </form>
                )}
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.devices')}
                icon={Laptop}
                description={t('accountUi.devices_desc')}
              >
                {sessionsLoading ? (
                  <p className="small">{t('accountUi.loading_devices')}</p>
                ) : sessions.length === 0 ? (
                  <p className="small">{t('accountUi.no_sessions')}</p>
                ) : (
                  <>
                    <div className="ac-list">
                      {sessions.map((s) => {
                        const isMobile = s.device_type === 'mobile';
                        const isTablet = s.device_type === 'tablet';
                        const DeviceIcon = isMobile ? Smartphone : isTablet ? Tablet : Laptop;

                        return (
                          <div key={s.id} className="ac-item" data-current={s.is_current || undefined}>
                            <span className={`ac-icon${s.is_current ? ' ac-icon-pumpkin' : ''}`}><DeviceIcon /></span>
                            <div className="ac-item-main">
                              <div className="ac-item-title">
                                {sessionLabel(s.device_name || s.os || 'Web Device', t)}
                                {s.is_current && <span className="tag tag-solid tag-success">{t('accountUi.current_device')}</span>}
                              </div>
                              <div className="ac-meta">
                                <span>{sessionLabel(s.browser || 'Web Browser', t)}</span>
                                {s.os && s.os !== s.device_name && <span>{sessionLabel(s.os, t)}</span>}
                                {s.country && <span>{regionName(s, i18n.language)}</span>}
                                {s.ip_address && <span className="mono">IP: {sessionLabel(s.ip_address, t)}</span>}
                                <span>
                                  {s.is_current ? t('accountUi.active') : t('accountUi.last_active', { date: new Date(s.last_active_at).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' }) })}
                                </span>
                              </div>
                            </div>

                            {!s.is_current && (
                              <button
                                type="button"
                                className="button button-danger button-sm"
                                onClick={() => handleRevokeSession(s.id)}
                                disabled={revokingSessionId === s.id}
                                aria-busy={revokingSessionId === s.id}
                              >
                                <LogOut />
                                {revokingSessionId === s.id ? t('accountUi.revoking') : t('accountUi.revoke')}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {sessions.length > 1 && (
                      <div className="row ac-end">
                        <button
                          type="button"
                          className="button button-danger"
                          onClick={handleRevokeOtherSessions}
                          disabled={revokingAllSessions}
                          aria-busy={revokingAllSessions}
                        >
                          <LogOut />
                          {revokingAllSessions ? t('accountUi.signing_out') : t('accountUi.sign_out_others')}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </SettingsCard>
            </>
          )}

          {activeTab === 'servers' && (
            <LinkedServersSection onToast={showToast} />
          )}

          {activeTab === 'api_keys' && (
            <>
              <SectionHead
                lead={t('accountUi.api_keys')}
                rest={t('accountUi.automation_tokens')}
                sub={t('accountUi.tokens_desc')}
              />

              {createdRawKey && (
                <div className="panel panel-pumpkin">
                  <div className="panel-body stack">
                    <p className="status">
                      <span className="mark-box mark-box-success"><Check /></span>
                      <span>{t('accountUi.token_success')}</span>
                    </p>
                    <p className="small">
                      <strong>{t('accountUi.copy_token_now')}</strong> {t('accountUi.token_warning')}
                    </p>
                    <div className="ac-secret"><code>{createdRawKey}</code></div>
                    <div className="row">
                      <button
                        type="button"
                        className="button button-primary button-sm"
                        onClick={handleCopyRawKey}
                      >
                        {copiedKey ? <Check /> : <Copy />}
                        <span>{copiedKey ? t('plugin.copied') : t('accountUi.copy_token')}</span>
                      </button>
                      <button
                        type="button"
                        className="button button-ghost button-sm"
                        onClick={() => setCreatedRawKey(null)}
                      >
                        {t('common.close')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <SettingsCard
                title={t('accountUi.generate_api_key')}
                icon={Key}
                description={t('accountUi.generate_api_key_desc')}
              >
                <form className="stack" onSubmit={handleCreateApiKey}>
                  <div className="fields ac-fields-2">
                    <Field label={t('accountUi.key_name')} hint={t('accountUi.key_name_hint')}>
                      <span className="control">
                        <input
                          type="text"
                          className="input"
                          placeholder={t('accountUi.key_name_example')}
                          value={newKeyName}
                          onChange={e => setNewKeyName(e.target.value)}
                          maxLength={64}
                          required
                        />
                      </span>
                    </Field>

                    <Field label={t('accountUi.expiration')} hint={t('accountUi.expiration_hint')}>
                      <Select
                        options={EXPIRY_OPTIONS.map(({ value, label }) => ({ value, label: t(label) }))}
                        value={String(newKeyExpiresIn)}
                        onChange={v => setNewKeyExpiresIn(Number(v))}
                      />
                    </Field>
                  </div>

                  <div className="stack">
                    <div className="ac-split">
                      <div className="stack ac-tight">
                        <span className="field-label">{t('accountUi.scopes')}</span>
                        <span className="field-hint">
                          {t('accountUi.scopes_hint')}
                        </span>
                      </div>
                      <div className="row">
                        <button type="button" onClick={selectAllScopes} className="button button-flat button-sm">
                          {t('accountUi.select_all')}
                        </button>
                        <button type="button" onClick={deselectAllScopes} className="button button-flat button-sm">
                          {t('accountUi.deselect_all')}
                        </button>
                      </div>
                    </div>

                    <div className="ac-scopes">
                      {SCOPE_CATEGORIES.map(cat => {
                        const catScopeKeys = cat.scopes.map(s => s.key);
                        const selectedCount = catScopeKeys.filter(k => selectedScopes.includes(k)).length;
                        const allSelected = selectedCount === catScopeKeys.length;
                        const someSelected = selectedCount > 0 && !allSelected;

                        return (
                          <div key={cat.id} className="ac-scope" data-on={selectedCount > 0 || undefined}>
                            <div className="ac-scope-head" onClick={() => toggleCategory(cat)}>
                              <input
                                type="checkbox"
                                className="check"
                                checked={allSelected}
                                ref={el => {
                                  if (el) el.indeterminate = someSelected;
                                }}
                                onChange={() => toggleCategory(cat)}
                                onClick={e => e.stopPropagation()}
                                aria-label={cat.name}
                              />
                              <div>
                                <strong>{cat.name}</strong>
                                <span className="small">{cat.description}</span>
                              </div>
                              <span className={`tag${selectedCount > 0 ? ' tag-pumpkin' : ''}`}>
                                {t('accountUi.permissions_selected', { count: selectedCount, total: catScopeKeys.length })}
                              </span>
                            </div>

                            <div className="ac-scope-body">
                              {cat.scopes.map(scope => {
                                const isChecked = selectedScopes.includes(scope.key);
                                return (
                                  <label key={scope.key} className="choice">
                                    <input
                                      type="checkbox"
                                      className="check"
                                      checked={isChecked}
                                      onChange={() => toggleScope(scope.key)}
                                    />
                                    <span>
                                      <span className="ac-scope-name">
                                        <code className={`tag ac-mono-tag${isChecked ? ' tag-info' : ''}`}>{scope.key}</code>
                                        {scope.name}
                                        {scope.devOnly && <span className="tag tag-pumpkin">{t('studio.settings.lead')}</span>}
                                      </span>
                                      <span className="small">{scope.description}</span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="row">
                    <button
                      type="submit"
                      className="button button-primary"
                      disabled={creatingKey || !newKeyName.trim() || selectedScopes.length === 0}
                      aria-busy={creatingKey}
                    >
                      <Plus />
                      {creatingKey ? t('accountUi.generating') : t('accountUi.generate_token')}
                    </button>
                  </div>
                </form>
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.active_tokens')}
                icon={Key}
                description={t('accountUi.active_tokens_desc')}
              >
                {apiKeysLoading ? (
                  <p className="small">{t('accountUi.loading_keys')}</p>
                ) : apiKeysError ? (
                  <p className="small" role="alert">{t(apiKeysError)}</p>
                ) : apiKeys.length === 0 ? (
                  <div className="blank">
                    <span className="ac-icon"><Key /></span>
                    <p className="h3">{t('accountUi.no_keys')}</p>
                    <p className="small">
                      {t('accountUi.no_keys_desc')}
                    </p>
                  </div>
                ) : (
                  <div className="ac-list">
                    {apiKeys.map(k => (
                      <div key={k.id} className="ac-item">
                        <div className="ac-item-main">
                          <div className="ac-item-title">
                            {k.name}
                            <code className="tag tag-info ac-mono-tag">{k.keyPrefix}</code>
                          </div>
                          <div className="ac-meta">
                            <span>{t('accountUi.token_created', { date: new Date(k.createdAt).toLocaleDateString(i18n.language) })}</span>
                            <span>{k.expiresAt ? t('accountUi.token_expires', { date: new Date(k.expiresAt).toLocaleDateString(i18n.language) }) : t('accountUi.no_expiration')}</span>
                            <span>{k.lastUsedAt ? t('accountUi.last_used', { date: new Date(k.lastUsedAt).toLocaleDateString(i18n.language) }) : t('accountUi.never_used')}</span>
                          </div>
                          {k.scopes && k.scopes.length > 0 && (
                            <div className="row ac-tags">
                              {k.scopes.map(s => (
                                <code key={s} className="tag ac-mono-tag">{s}</code>
                              ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          className="button button-danger button-sm"
                          onClick={() => handleRevokeApiKey(k.id)}
                          disabled={revokingKeyId === k.id}
                          aria-busy={revokingKeyId === k.id}
                        >
                          <Trash2 />
                          {revokingKeyId === k.id ? t('accountUi.revoking') : t('accountUi.revoke')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.use_token')}
                icon={Terminal}
                description={t('accountUi.use_token_desc')}
              >
                <p className="small">
                  <Trans i18nKey="accountUi.token_usage" components={{ header: <code className="mono pumpkin" /> }} />
                </p>
                <div className="cmd">
                  <code>
                    curl -H "Authorization: Bearer pmk_your_token_here" \<br />
                    &nbsp;&nbsp;https://market.pumpkinmc.org/api/v1/rest/plugins/1/download -o my_plugin.wasm
                  </code>
                </div>
              </SettingsCard>
            </>
          )}

          {activeTab === 'developer' && (
            <>
              <SectionHead
                lead={t('studio.settings.lead', 'Developer')}
                rest={t('studio.settings.rest', 'Account & Payouts')}
                sub={t('studio.settings.sub', 'Manage your creator identity, support information, and payout settings.')}
              />

              {!user?.is_developer ? (
                <SettingsCard title={t('studio.settings.become_dev_title', 'Become a Developer')} icon={Sparkles}
                  description={t('studio.settings.become_dev_desc', 'Unlock developer features to publish free or paid plugins to PumpkinMarket.')}>
                  <div className="blank">
                    <span className="ac-badge"><Code /></span>
                    <p className="h3">{t('studio.settings.no_profile_title', "You haven't set up a Developer Profile yet.")}</p>
                    <p className="small">
                      {t('studio.settings.no_profile_desc', 'Individual creators and organizations can publish plugins for $0. Start your onboarding now!')}
                    </p>
                    <button
                      className="button button-primary"
                      onClick={() => setIsDevModalOpen(true)}
                    >
                      <Sparkles /> {t('studio.settings.complete_onboarding_btn', 'Complete Developer Onboarding')}
                    </button>
                  </div>
                </SettingsCard>
              ) : (
                <>
                  {devProfile && (
                    <SettingsCard title={t('studio.settings.identity_title', 'Developer Identity')} icon={Building2}
                      description={t('studio.settings.identity_desc', 'Your public developer information shown on plugin pages.')}>
                      <div className="ac-avatar-row">
                        <span className="avatar avatar-xl">
                          {(devProfile.avatar_url || user?.avatar_url) ? (
                            <img src={devProfile.avatar_url || user?.avatar_url || undefined} alt={devProfile.display_name || user?.username || ''} />
                          ) : (
                            (devProfile.display_name || user?.username || '?').charAt(0).toUpperCase()
                          )}
                        </span>
                        <div className="stack ac-tight">
                          <span className="field-label">{t('studio.settings.avatar_label', 'Developer Profile Picture')}</span>
                          <span className="field-hint">{t('studio.settings.avatar_hint', 'Displayed on your public developer profile and plugin pages. PNG, JPEG, or WebP (max 2 MB).')}</span>
                          <div className="row" style={{ marginTop: 4 }}>
                            <button
                              type="button"
                              className="button button-sm"
                              onClick={() => avatarInputRef.current?.click()}
                              disabled={avatarBusy}
                            >
                              <Upload size={14} />
                              {avatarBusy
                                ? t('studio.onboarding.uploading', 'Uploading…')
                                : (devProfile.avatar_url || user?.avatar_url)
                                  ? t('studio.onboarding.change_picture', 'Change Picture')
                                  : t('studio.onboarding.upload_picture', 'Upload Picture')}
                            </button>
                            {(devProfile.avatar_url || user?.avatar_url) && (
                              <button
                                type="button"
                                className="button button-ghost button-sm"
                                onClick={() => handleAvatarRemove(true)}
                                disabled={avatarBusy}
                              >
                                <Trash2 size={14} />
                                {t('studio.onboarding.remove_picture', 'Remove')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <form className="fields ac-fields-2" onSubmit={handleUpdateDevProfile}>
                        <Field label={t('studio.settings.entity_type', 'Entity Type')}>
                          <span className="control">
                            <input
                              className="input"
                              type="text"
                              value={devProfile.entity_type === 'organization' ? t('studio.settings.entity_org', 'Organization / Studio') : t('studio.settings.entity_ind', 'Individual Developer')}
                              disabled
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.public_display_name', 'Public Display Name')} hint={t('studio.settings.public_display_hint', 'Shown on your public developer profile and plugin listings.')}>
                          <span className={`control${devNameAvailable && !devNameChecking && !devNameError ? ' ac-valid' : ''}`}>
                            <input
                              id="devDisplayName"
                              name="displayName"
                              className="input"
                              type="text"
                              value={devProfileForm.displayName}
                              onChange={e => setDevProfileForm({ ...devProfileForm, displayName: e.target.value })}
                              autoComplete="nickname"
                              required
                              aria-invalid={devNameError ? true : undefined}
                            />
                            {devNameChecking && <span className="loading" />}
                          </span>
                          {devNameChecking && (
                            <span className="field-hint">{t('studio.settings.checking_availability', 'Checking availability…')}</span>
                          )}
                          {devNameError && (
                            <span className="field-error"><AlertCircle size={14} />{t(devNameError)}</span>
                          )}
                          {devNameAvailable && !devNameChecking && !devNameError && (
                            <span className="field-hint ac-hint-ok">{t('studio.settings.name_available', 'Developer name is available')}</span>
                          )}
                        </Field>

                        <Field label={t('studio.settings.legal_name', 'Legal Full Name / Business Name')} hint={t('studio.settings.legal_name_hint', 'Used for internal verification & tax compliance')}>
                          <span className="control">
                            <input
                              id="devLegalName"
                              name="legalName"
                              className="input"
                              type="text"
                              value={devProfileForm.legalName}
                              onChange={e => setDevProfileForm({ ...devProfileForm, legalName: e.target.value })}
                              autoComplete="name"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.street_address', 'Street Address')}>
                          <span className="control">
                            <input
                              id="devStreetAddress"
                              name="streetAddress"
                              className="input"
                              type="text"
                              value={devProfileForm.streetAddress}
                              onChange={e => setDevProfileForm({ ...devProfileForm, streetAddress: e.target.value })}
                              placeholder={t('accountUi.street_example')}
                              autoComplete="street-address"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.city', 'City')}>
                          <span className="control">
                            <input
                              id="devCity"
                              name="city"
                              className="input"
                              type="text"
                              value={devProfileForm.city}
                              onChange={e => setDevProfileForm({ ...devProfileForm, city: e.target.value })}
                              autoComplete="address-level2"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.postal_code', 'Postal / ZIP Code')}>
                          <span className="control">
                            <input
                              id="devPostalCode"
                              name="postalCode"
                              className="input"
                              type="text"
                              value={devProfileForm.postalCode}
                              onChange={e => setDevProfileForm({ ...devProfileForm, postalCode: e.target.value })}
                              autoComplete="postal-code"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.vat_id', 'VAT / Tax ID')} hint={t('studio.settings.vat_id_hint', 'Optional for businesses')}>
                          <span className="control">
                            <input
                              id="devVatId"
                              name="vatId"
                              className="input"
                              type="text"
                              value={devProfileForm.vatId}
                              onChange={e => setDevProfileForm({ ...devProfileForm, vatId: e.target.value })}
                              placeholder="EU123456789"
                              autoComplete="off"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.support_email', 'Support Email')} hint={t('studio.settings.support_email_hint', 'Public email for plugin buyers to contact you')}>
                          <span className="control">
                            <input
                              id="devSupportEmail"
                              name="supportEmail"
                              className="input"
                              type="email"
                              value={devProfileForm.supportEmail}
                              onChange={e => setDevProfileForm({ ...devProfileForm, supportEmail: e.target.value })}
                              placeholder="support@domain.com"
                              autoComplete="email"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.website_url', 'Website URL')}>
                          <span className="control">
                            <input
                              id="devWebsiteUrl"
                              name="websiteUrl"
                              className="input"
                              type="url"
                              value={devProfileForm.websiteUrl}
                              onChange={e => setDevProfileForm({ ...devProfileForm, websiteUrl: e.target.value })}
                              placeholder="https://website.com"
                              autoComplete="url"
                            />
                          </span>
                        </Field>

                        <Field label={t('studio.settings.github_profile', 'GitHub Profile')}>
                          <span className="control">
                            <input
                              id="devGithubUrl"
                              name="githubUrl"
                              className="input"
                              type="text"
                              value={devProfileForm.githubUrl}
                              onChange={e => setDevProfileForm({ ...devProfileForm, githubUrl: e.target.value })}
                              placeholder="https://github.com/username"
                              autoComplete="url"
                            />
                          </span>
                        </Field>

                        <div className="row ac-span">
                          <SaveBtn isSaving={saving['devProfile']} disabled={Boolean(devNameError) || devNameChecking} label={t('studio.settings.save_dev_info', 'Save Developer Info')} />
                        </div>
                      </form>
                    </SettingsCard>
                  )}

                  <SettingsCard title={t('studio.settings.payouts_title', 'Developer Payouts (Paid Plugins)')} icon={CreditCard}
                    description={t('studio.settings.payouts_desc', 'Add your bank account to receive earnings from paid plugin sales. Optional for free plugins.')}>
                    {user?.stripe_ready ? (
                      <>
                        <div className="status ac-status-block">
                          <span className="mark-box mark-box-success"><Check /></span>
                          <div>
                            <strong>{t('studio.settings.payout_connected', 'Payout account connected')}</strong>
                            <p className="small">{t('studio.settings.payout_connected_desc', 'Your payouts are active and ready to receive funds from paid plugin sales.')}</p>
                          </div>
                        </div>
                        <div className="row">
                          <button className="button" onClick={handleGoToStripe} disabled={isStripeLoading} aria-busy={isStripeLoading}>
                            {isStripeLoading ? t('studio.settings.opening', 'Opening…') : t('studio.settings.go_to_payout_dashboard', 'Go to Payout Dashboard →')}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <BankPayoutSection defaultCountry={user?.country} onToast={showToast} />
                        {devProfile?.stripe_account_id && (
                          <div className="row">
                            <button className="button" onClick={handleConnectStripe} disabled={isStripeLoading} aria-busy={isStripeLoading}>
                              {isStripeLoading ? t('studio.settings.redirecting', 'Redirecting…') : t('studio.settings.continue_payout_setup', 'Continue Payout Setup →')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </SettingsCard>

                  <SettingsCard title={t('studio.settings.faq_title', 'Payout FAQ')} icon={Lock}>
                    <div className="ac-faq">
                      {[
                        { q: t('studio.settings.faq_q1', 'Can I upload free plugins without a payout account?'), a: t('studio.settings.faq_a1', 'Yes! A payout account is only required if you want to sell paid plugins.') },
                        { q: t('studio.settings.faq_q2', 'When do I get paid for sales?'), a: user?.stripe_ready ? t('studio.settings.faq_a2_stripe', 'Earnings are transferred automatically within 2–7 business days according to your payout schedule.') : t('studio.settings.faq_a2', 'Sales are added to your balance and become available after a 30-day hold for refunds. Available earnings are sent to your bank account once a month.') },
                        { q: t('studio.settings.faq_q3', 'What platform fee applies?'), a: t('studio.settings.faq_a3', 'PumpkinMarket takes a platform commission per sale. Standard payment processing fees apply.') },
                      ].map(({ q, a }) => (
                        <div key={q}>
                          <p className="h3">{q}</p>
                          <p className="small">{a}</p>
                        </div>
                      ))}
                    </div>
                  </SettingsCard>
                </>
              )}
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              <SectionHead lead={t('accountUi.notification')} rest={t('accountUi.preferences')} sub={t('accountUi.notifications_desc')} />

              <SettingsCard title={t('accountUi.email_notifications')} icon={Mail}
                description={t('accountUi.email_notifications_desc')}>
                <div className="ac-toggles">
                  <Toggle
                    checked={notifPrefs.purchaseEmail}
                    onChange={v => setNotifPrefs(p => ({ ...p, purchaseEmail: v }))}
                    label={t('accountUi.new_purchase')}
                    desc={t('accountUi.new_purchase_desc')}
                  />
                  <Toggle
                    checked={notifPrefs.reviewEmail}
                    onChange={v => setNotifPrefs(p => ({ ...p, reviewEmail: v }))}
                    label={t('accountUi.new_review')}
                    desc={t('accountUi.new_review_desc')}
                  />
                  <Toggle
                    checked={notifPrefs.updateEmail}
                    onChange={v => setNotifPrefs(p => ({ ...p, updateEmail: v }))}
                    label={t('accountUi.market_updates')}
                    desc={t('accountUi.market_updates_desc')}
                  />
                  <Toggle
                    checked={notifPrefs.marketingEmail}
                    onChange={v => setNotifPrefs(p => ({ ...p, marketingEmail: v }))}
                    label={t('accountUi.promotions')}
                    desc={t('accountUi.promotions_desc')}
                  />
                </div>
                <div className="row">
                  <button
                    className="button button-primary"
                    onClick={() => showToast('accountUi.notifications_saved')}
                  >
                    {t('cookie.save')}
                  </button>
                </div>
              </SettingsCard>
            </>
          )}

          {activeTab === 'library' && (
            <>
              <SectionHead lead={t('accountUi.my')} rest={t('accountUi.library')} sub={t('accountUi.library_desc')}>
                {library.length > 0 && (
                  <span className="label mono ac-count">
                    {library.length === 1 ? t('search.plugin_count') : t('search.plugins_count', { count: library.length })}
                  </span>
                )}
              </SectionHead>

              {libraryLoading && (
                <div className="catalogue">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="skeleton ac-skeleton" />
                  ))}
                </div>
              )}

              {libraryError && (
                <div className="notice notice-warning ac-alert" role="alert">
                  <span className="mark-box mark-box-warning"><AlertTriangle /></span>
                  <p className="notice-text">{t('accountUi.library_failed')}</p>
                </div>
              )}

              {!libraryLoading && !libraryError && library.length === 0 && (
                <div className="blank">
                  <span className="ac-icon"><Package /></span>
                  <p className="h2"><Trans i18nKey="accountUi.library_empty" components={{ accent: <span className="mark" /> }} /></p>
                  <p className="small">{t('accountUi.library_empty_desc')}</p>
                  {IS_ACCOUNTS_SURFACE ? (
                    <a href={getMarketUrl('/search')} className="button button-primary">
                      {t('profile.library.browse_btn')}
                    </a>
                  ) : (
                    <Link to="/" className="button button-primary">
                      {t('profile.library.browse_btn')}
                    </Link>
                  )}
                </div>
              )}

              {!libraryLoading && !libraryError && library.length > 0 && (
                <div className="catalogue ac-library">
                  {library.map(entry => {
                    const pluginPath = getPluginUrl({ id: entry.plugin_id, public_id: entry.public_id, name: entry.name });
                    const cardInner = (
                      <>
                      <div className="entry-cover">
                        {entry.preview_path ? (
                          <img src={entry.preview_path} alt={entry.name} />
                        ) : (
                          <div className="placeholder">
                            <span className="avatar">{entry.name.charAt(0).toUpperCase()}</span>
                          </div>
                        )}
                        <div className="entry-flags">
                          <span className={`sticker sticker-sm ${entry.is_preorder ? '' : 'sticker-success'}`}>
                            {entry.is_preorder ? t('profile.library.preorder_badge') : t('accountUi.owned')}
                          </span>
                        </div>
                      </div>
                      <div className="entry-body">
                        {entry.category && (
                          <div className="entry-meta">
                            <span className="label">{categoryLabel(entry.category)}</span>
                          </div>
                        )}
                        <h3 className="entry-name">{entry.name}</h3>
                        <p className="entry-by"><Trans i18nKey="accountUi.plugin_author" values={{ name: entry.dev_name }} components={{ strong: <strong /> }} /></p>
                        <div className="entry-foot">
                          <span className="cost">€{(entry.amount_cents / 100).toFixed(2)}</span>
                          <span className="small">
                            {new Date(entry.purchased_at).toLocaleDateString(i18n.language, {
                              year: 'numeric', month: 'short', day: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                      </>
                    );

                    return IS_ACCOUNTS_SURFACE ? (
                      <a key={entry.plugin_id} href={getMarketUrl(pluginPath)} className="entry">
                        {cardInner}
                      </a>
                    ) : (
                      <Link key={entry.plugin_id} to={pluginPath} className="entry">
                        {cardInner}
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <SectionHead
                lead={t('accountUi.privacy')}
                rest={t('accountUi.and_data')}
                sub={t('accountUi.privacy_desc')}
              />

              <SettingsCard
                title={t('accountUi.export_data')}
                icon={Download}
                description={t('accountUi.export_data_desc')}
              >
                <p className="small">
                  {t('accountUi.export_data_hint')}
                </p>
                <div className="row">
                  <button
                    type="button"
                    onClick={handleExportData}
                    className="button button-primary"
                    disabled={isExporting}
                    aria-busy={isExporting}
                  >
                    <Download />
                    {isExporting ? t('accountUi.exporting') : t('accountUi.download_export')}
                  </button>
                </div>
              </SettingsCard>

              <SettingsCard
                title={t('cookie.banner_title')}
                icon={Sliders}
                description={t('accountUi.cookie_desc')}
              >
                <p className="small">
                  {t('accountUi.cookie_hint')}
                </p>
                <div className="row">
                  <button
                    type="button"
                    onClick={openCookiePreferencesModal}
                    className="button"
                  >
                    <Sliders />
                    {t('accountUi.manage_cookies')}
                  </button>
                </div>
              </SettingsCard>

              <SettingsCard
                title={t('accountUi.privacy_controls')}
                icon={ShieldCheck}
                description={t('accountUi.privacy_controls_desc')}
              >
                <div className="ac-faq">
                  <div>
                    <p className="h3">{t('accountUi.portability')}</p>
                    <p className="small">{t('accountUi.portability_desc')}</p>
                  </div>
                  <div>
                    <p className="h3">{t('accountUi.update_info')}</p>
                    <p className="small">{t('accountUi.update_info_desc')}</p>
                  </div>
                  <div>
                    <p className="h3">{t('accountUi.delete_info')}</p>
                    <p className="small">{t('accountUi.delete_info_desc')}</p>
                  </div>
                  <div>
                    <p className="h3">{t('accountUi.contact')}</p>
                    <p className="small">
                      <Trans i18nKey="accountUi.privacy_contact" components={{ contact: <a href="mailto:privacy@pumpkinmc.org" className="link link-pumpkin" /> }} />
                    </p>
                  </div>
                </div>
              </SettingsCard>
            </>
          )}

          {activeTab === 'danger' && (
            <>
              <header className="ac-section-head">
                <h2 className="h1"><Trans i18nKey="accountUi.danger_title" components={{ accent: <span className="mark ac-mark-danger" /> }} /></h2>
                <p className="small">{t('accountUi.irreversible')}</p>
              </header>

              <div className="notice notice-danger ac-danger">
                <span className="sticker sticker-danger"><Trash2 size={13} /> {t('accountUi.delete_info')}</span>
                <p className="notice-text">
                  <strong>{t('accountUi.delete_warning')}</strong>
                  {' '}{t('accountUi.delete_payouts')}
                </p>
                <button
                  onClick={handleDeleteAccount}
                  className="button button-danger"
                >
                  <Trash2 />
                  {t('accountUi.delete_permanent')}
                </button>
              </div>
            </>
          )}

        </div>
      </div>

      <DeveloperOnboardingModal
        isOpen={isDevModalOpen}
        onClose={() => setIsDevModalOpen(false)}
        onSuccess={() => {
          refreshUser?.();
          setActiveTab('developer');
        }}
      />

      <RecoveryCodesModal
        isOpen={showCodesModal}
        codes={generatedCodes}
        onClose={() => setShowCodesModal(false)}
      />

      <ChangePasswordModal
        isOpen={showChangePasswordModal}
        onClose={() => setShowChangePasswordModal(false)}
        onSuccess={() => {
          showToast('accountUi.password_changed', 'success');
          fetchSessions();
        }}
      />
    </div>
  );
};

export default SettingsPage;
