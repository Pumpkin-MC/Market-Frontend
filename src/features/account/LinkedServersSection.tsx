import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SettingsMessage } from './SettingsPage';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowBigUp,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  GitFork,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import api from '../../lib/api';
import i18n from '../../lib/i18n';
import { regionName } from '../../lib/regions';
import { playerBreakdownLabel, pluginLanguageLabel, relativeServerTime } from '../servers/format';
import {
  IS_ACCOUNTS_SURFACE,
  getMarketUrl,
  getServerDetailUrl,
  getServersUrl,
  useCrossSubdomainSso,
} from '../../lib/domains';
import { validateAndSanitizeImage } from '../../lib/fileValidation';
import { getPluginUrl } from '../../lib/url';
import { ServerTagPicker } from '../servers/ServerTagBadge';
import {
  MAX_SERVER_TAGS,
  type OwnerServerListingResponse,
} from '../servers/constants';
import {
  ServerTopologyGraph,
  type ServerTopologyEdge,
  type UnlinkedProxyBackend,
} from './ServerTopologyGraph';

export interface LinkedServerSummary {
  id: number;
  serverPublicKey: string;
  displayName: string;
  serverType: string;
  serverVersion: string | null;
  minecraftVersion: string | null;
  isOnline: boolean;
  hasTelemetry: boolean;
  onlinePlayers: number;
  maxPlayers: number;
  onlineMode?: boolean | null;
  ramAllocatedMb: number | null;
  totalRamMb: number | null;
  cpuCores: number | null;
  cpuModel: string | null;
  os: string | null;
  arch: string | null;
  country: string | null;
  countryName: string | null;
  pluginsCount: number;
  isPublic: boolean;
  linkedAt: string;
  firstSeen: string | null;
  lastPing: string | null;
}

interface TelemetryPoint {
  timestamp: string;
  onlinePlayers: number;
  maxPlayers: number;
  ramAllocatedMb: number | null;
  totalRamMb: number | null;
}

interface PluginEntry {
  name: string;
  version: string | null;
  language: string | null;
  marketPublicId: string | null;
  marketPluginId: number | null;
}

interface CrashEntry {
  crashGroupId: number;
  pluginId: number;
  pluginPublicId: string | null;
  pluginName: string;
  pluginVersion: string;
  trapCode: string;
  errorMessage: string;
  status: string;
  occurrences: number;
  lastSeen: string;
}

interface DistributionItem {
  label: string;
  count: number;
  percentage: number;
}

interface PlayerBreakdown {
  uniquePlayers: number;
  editions: DistributionItem[];
  clientBrands: DistributionItem[];
  locales: DistributionItem[];
  viewDistances: DistributionItem[];
}

interface NewVsReturningPoint {
  timestamp: string;
  newPlayers: number;
  returningPlayers: number;
}

interface BounceRateStats {
  percentage: number | null;
  bouncedPlayers: number;
  firstTimeJoins: number;
}

interface RetentionCohort {
  percentage: number | null;
  retained: number;
  eligible: number;
}

interface RetentionStats {
  d1: RetentionCohort;
  d7: RetentionCohort;
  d30: RetentionCohort;
}

interface PlaytimeStats {
  avgSessionSecs: number;
  medianSessionSecs: number;
  totalSessions: number;
  tiers: DistributionItem[];
}

interface PeakHeatmapCell {
  dayOfWeek: number;
  hourUtc: number;
  avgPlayers: number;
  peakPlayers: number;
}

interface PlayerAnalytics {
  dau: number;
  wau: number;
  mau: number;
  bucketUnit: 'hour' | 'day' | string;
  newVsReturning: NewVsReturningPoint[];
  bounceRate: BounceRateStats;
  retention: RetentionStats;
  playtime: PlaytimeStats;
  peakHeatmap: PeakHeatmapCell[];
}

interface LinkedServerTelemetryDetail {
  server: LinkedServerSummary;
  range: '24h' | '7d' | '30d';
  peakPlayers: number;
  avgPlayers: number;
  samples: TelemetryPoint[];
  plugins: PluginEntry[];
  crashes: CrashEntry[];
  playerBreakdown?: PlayerBreakdown;
  playerAnalytics?: PlayerAnalytics;
}

interface ServerNetworkTopologyResponse {
  servers: LinkedServerSummary[];
  edges: ServerTopologyEdge[];
  unlinkedBackends: UnlinkedProxyBackend[];
}

function weekdays(width: 'short' | 'long') {
  const formatter = new Intl.DateTimeFormat(i18n.language, { weekday: width, timeZone: 'UTC' });
  // The telemetry week starts on Monday, as did January 2024.
  return Array.from({ length: 7 }, (_, day) => formatter.format(Date.UTC(2024, 0, day + 1)));
}

const formatDuration = (secs: number | null | undefined): string => {
  if (secs == null || secs <= 0) return '—';
  const rounded = Math.round(secs);
  if (rounded < 60) return i18n.t('serversUi.seconds', { seconds: rounded });
  const mins = Math.floor(rounded / 60);
  const remSecs = rounded % 60;
  if (mins < 60) {
    return remSecs > 0
      ? i18n.t('serversUi.minutesSeconds', { minutes: mins, seconds: remSecs })
      : i18n.t('serversUi.minutes', { minutes: mins });
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0
    ? i18n.t('serversUi.hoursMinutes', { hours, minutes: remMins })
    : i18n.t('serversUi.hours', { hours });
};

const formatMemory = (mb: number | null | undefined): string => {
  if (mb == null || mb <= 0) return '—';
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb} MB`;
};

export const LinkedServersSection: React.FC<{
  onToast?: (message: SettingsMessage, type: 'success' | 'error') => void;
}> = ({ onToast }) => {
  const { t, i18n: { language } } = useTranslation();
  const languageNames = React.useMemo(
    () => new Intl.DisplayNames(language, { type: 'language', fallback: 'none' }),
    [language],
  );
  const sso = useCrossSubdomainSso();
  const [searchParams, setSearchParams] = useSearchParams();
  const [servers, setServers] = useState<LinkedServerSummary[]>([]);
  const [topologyEdges, setTopologyEdges] = useState<ServerTopologyEdge[]>([]);
  const [unlinkedBackends, setUnlinkedBackends] = useState<UnlinkedProxyBackend[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const raw = searchParams.get('server');
    return raw ? Number(raw) || null : null;
  });

  const [range, setRange] = useState<'24h' | '7d' | '30d'>('24h');
  const [detail, setDetail] = useState<LinkedServerTelemetryDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(selectedId != null);

  const [copiedCmd, setCopiedCmd] = useState<'pumpkin' | 'vine' | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmUnlinkId, setConfirmUnlinkId] = useState<number | null>(null);

  const [listing, setListing] = useState<OwnerServerListingResponse | null>(null);
  const [loadingListing, setLoadingListing] = useState(selectedId != null);
  const [savingListing, setSavingListing] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const iconInputRef = useRef<HTMLInputElement | null>(null);

  const [formIsListed, setFormIsListed] = useState(false);
  const [formJavaAddress, setFormJavaAddress] = useState('');
  const [formBedrockAddress, setFormBedrockAddress] = useState('');
  const [formTagline, setFormTagline] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formTags, setFormTags] = useState<string[]>([]);
  const [formWebsiteUrl, setFormWebsiteUrl] = useState('');
  const [formDiscordUrl, setFormDiscordUrl] = useState('');

  const syncListingForm = (data: OwnerServerListingResponse) => {
    setListing(data);
    setFormIsListed(data.isListed);
    setFormJavaAddress(data.javaAddress || '');
    setFormBedrockAddress(data.bedrockAddress || '');
    setFormTagline(data.tagline || '');
    setFormDescription(data.description || '');
    setFormTags(data.tags || []);
    setFormWebsiteUrl(data.websiteUrl || '');
    setFormDiscordUrl(data.discordUrl || '');
  };

  const fetchServers = useCallback(
    () =>
      api
        .get<ServerNetworkTopologyResponse>('/user/servers/topology')
        .then((res) => {
          const list = res.data?.servers || [];
          setServers(list);
          setTopologyEdges(res.data?.edges || []);
          setUnlinkedBackends(res.data?.unlinkedBackends || []);
          setSelectedId((prev) => {
            if (prev && list.some((s) => s.id === prev)) return prev;
            // Prefer selecting a root Vine proxy first when present so network overview is front-and-center
            const firstVine = list.find((s) => s.serverType === 'vine');
            return firstVine?.id ?? list[0]?.id ?? null;
          });
        })
        .catch(() => {
          onToast?.('serversUi.loadServersError', 'error');
        })
        .finally(() => {
          setLoadingList(false);
        }),
    [onToast]
  );

  const loadServers = useCallback(() => {
    setLoadingList(true);
    return fetchServers();
  }, [fetchServers]);

  const fetchDetail = useCallback(
    (serverId: number, selectedRange: '24h' | '7d' | '30d') =>
      api
        .get<LinkedServerTelemetryDetail>(`/user/servers/${serverId}/telemetry?range=${selectedRange}`)
        .then((res) => {
          setDetail(res.data);
        })
        .catch(() => {
          onToast?.('serversUi.loadTelemetryError', 'error');
        })
        .finally(() => {
          setLoadingDetail(false);
        }),
    [onToast]
  );

  const loadDetail = (serverId: number, selectedRange: '24h' | '7d' | '30d') => {
    setLoadingDetail(true);
    return fetchDetail(serverId, selectedRange);
  };

  // Reset detail/listing state synchronously when the selected server or range changes;
  // the effects below then fetch the new data.
  const [prevDetailKey, setPrevDetailKey] = useState({ selectedId, range });
  if (prevDetailKey.selectedId !== selectedId || prevDetailKey.range !== range) {
    setPrevDetailKey({ selectedId, range });
    if (selectedId != null) {
      setLoadingDetail(true);
    } else {
      setDetail(null);
    }
  }
  const [prevListingId, setPrevListingId] = useState(selectedId);
  if (prevListingId !== selectedId) {
    setPrevListingId(selectedId);
    if (selectedId != null) {
      setLoadingListing(true);
    } else {
      setListing(null);
    }
  }

  useEffect(() => {
    // loadingList starts out true, so the initial load can skip loadServers' reset.
    void fetchServers();
  }, [fetchServers]);

  useEffect(() => {
    if (selectedId != null) {
      void fetchDetail(selectedId, range);
    }
  }, [fetchDetail, range, selectedId]);

  useEffect(() => {
    if (selectedId == null) return;
    const loadListing = async (serverId: number) => {
      try {
        const res = await api.get<OwnerServerListingResponse>(
          `/user/servers/${serverId}/listing`
        );
        syncListingForm(res.data);
      } catch {
        onToast?.('serversUi.loadListingError', 'error');
      } finally {
        setLoadingListing(false);
      }
    };
    void loadListing(selectedId);
  }, [onToast, selectedId]);

  const handleSelectServer = (id: number) => {
    setSelectedId(id);
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'servers');
    next.set('server', String(id));
    setSearchParams(next, { replace: true });
  };

  const handleCopyCommand = (kind: 'pumpkin' | 'vine') => {
    navigator.clipboard.writeText(kind === 'vine' ? 'vine link' : 'pumpkin link');
    setCopiedCmd(kind);
    setTimeout(() => setCopiedCmd((prev) => (prev === kind ? null : prev)), 2000);
  };

  const handleConnectServer = async (
    proxyServerId: number,
    backendServerId: number,
    routeLabel: string | null,
    isDefault: boolean
  ): Promise<boolean> => {
    try {
      await api.post(`/user/servers/${proxyServerId}/connections`, {
        backendServerId,
        routeLabel,
        isDefault,
      });
      await loadServers();
      onToast?.('serversUi.connected', 'success');
      return true;
    } catch {
      onToast?.('serversUi.connectFailed', 'error');
      return false;
    }
  };

  const handleDisconnectServer = async (
    proxyServerId: number,
    backendServerId: number
  ): Promise<void> => {
    try {
      await api.delete(`/user/servers/${proxyServerId}/connections/${backendServerId}`);
      await loadServers();
      onToast?.('serversUi.disconnected', 'success');
    } catch {
      onToast?.('serversUi.disconnectFailed', 'error');
    }
  };

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleSaveRename = async (serverId: number) => {
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    try {
      const res = await api.patch(`/user/servers/${serverId}`, { displayName: trimmed });
      const updatedName = res.data?.displayName || trimmed;
      setServers((prev) =>
        prev.map((s) => (s.id === serverId ? { ...s, displayName: updatedName } : s))
      );
      setDetail((prev) =>
        prev && prev.server.id === serverId
          ? { ...prev, server: { ...prev.server, displayName: updatedName } }
          : prev
      );
      setRenamingId(null);
      void loadServers();
      onToast?.('serversUi.renamed', 'success');
    } catch {
      onToast?.('serversUi.renameFailed', 'error');
    }
  };

  const handleUnlink = async (serverId: number) => {
    try {
      await api.delete(`/user/servers/${serverId}`);
      setConfirmUnlinkId(null);
      setTopologyEdges((prev) =>
        prev.filter((e) => e.proxyServerId !== serverId && e.backendServerId !== serverId)
      );
      setUnlinkedBackends((prev) => prev.filter((u) => u.proxyServerId !== serverId));
      setServers((prev) => {
        const remaining = prev.filter((s) => s.id !== serverId);
        if (selectedId === serverId) {
          setSelectedId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      onToast?.('serversUi.removedLink', 'success');
    } catch {
      onToast?.('serversUi.unlinkFailed', 'error');
    }
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeServer) return;
    setSavingListing(true);
    try {
      const res = await api.put<OwnerServerListingResponse>(
        `/user/servers/${activeServer.id}/listing`,
        {
          isListed: formIsListed,
          javaAddress: formJavaAddress.trim(),
          bedrockAddress: formBedrockAddress.trim() || null,
          tagline: formTagline.trim(),
          description: formDescription,
          tags: formTags,
          websiteUrl: formWebsiteUrl.trim() || null,
          discordUrl: formDiscordUrl.trim() || null,
        }
      );
      syncListingForm(res.data);
      setServers((prev) =>
        prev.map((s) => (s.id === activeServer.id ? { ...s, isPublic: res.data.isListed } : s))
      );
      onToast?.(res.data.isListed ? 'serversUi.published' : 'serversUi.savedListing', 'success');
    } catch {
      onToast?.('serversUi.saveFailed', 'error');
    } finally {
      setSavingListing(false);
    }
  };

  const handleIconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile || !activeServer) return;

    setUploadingIcon(true);
    try {
      const validated = await validateAndSanitizeImage(rawFile, {
        maxWidth: 512,
        maxHeight: 512,
        minWidth: 32,
        minHeight: 32,
        quality: 0.9,
      });
      if (!validated.valid || !validated.file) {
        onToast?.(validated.error ?? 'serversUi.invalidIcon', 'error');
        return;
      }

      const fd = new FormData();
      fd.append('image', validated.file);
      const res = await api.post<{ iconUrl: string }>(
        `/user/servers/${activeServer.id}/icon`,
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setListing((prev) => (prev ? { ...prev, iconUrl: res.data.iconUrl } : prev));
      onToast?.('serversUi.updatedIcon', 'success');
    } catch {
      onToast?.('serversUi.uploadFailed', 'error');
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleRemoveIcon = async () => {
    if (!activeServer) return;
    setUploadingIcon(true);
    try {
      await api.delete(`/user/servers/${activeServer.id}/icon`);
      setListing((prev) => (prev ? { ...prev, iconUrl: null } : prev));
      onToast?.('serversUi.removedIcon', 'success');
    } catch {
      onToast?.('serversUi.removeFailed', 'error');
    } finally {
      setUploadingIcon(false);
    }
  };

  const activeServer =
    detail?.server || servers.find((s) => s.id === selectedId) || null;

  const breakdown = detail?.playerBreakdown;
  const playerRows = (key: Exclude<keyof PlayerBreakdown, 'uniquePlayers'>) =>
    breakdown?.[key].slice(0, 6).map(item => ({
      ...item,
      display: playerBreakdownLabel(key, item.label, languageNames, t),
    })) ?? [];

  const tierLabels = {
    Casual: t('serversUi.casual'),
    Regular: t('serversUi.regular'),
    Core: t('serversUi.core'),
  };

  const rangeLabels = {
    '24h': t('serversUi.rangeDay'),
    '7d': t('serversUi.rangeWeek'),
    '30d': t('serversUi.rangeMonth'),
  };
  const rangeLabel = rangeLabels[range];
  const isVine = activeServer?.serverType === 'vine';
  const nodeName = isVine ? t('serversUi.vineProxy') : t('serversUi.serverNoun');
  const configFile = isVine ? 'vine.toml' : 'pumpkin.toml';

  const chartData = (detail?.samples || []).map((pt) => {
    const d = new Date(pt.timestamp);
    const label =
      range === '24h'
        ? d.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', hour: '2-digit' });
    return {
      label,
      fullTime: d.toLocaleString(i18n.language),
      onlinePlayers: pt.onlinePlayers,
      ramGb: pt.ramAllocatedMb != null ? Number((pt.ramAllocatedMb / 1024).toFixed(2)) : null,
    };
  });

  const ramPct =
    activeServer?.ramAllocatedMb && activeServer?.totalRamMb && activeServer.totalRamMb > 0
      ? Math.min(100, Math.round((activeServer.ramAllocatedMb / activeServer.totalRamMb) * 100))
      : null;

  return (
    <div className="stack">
      <header className="ac-section-head">
        <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 className="h1">
              <Trans i18nKey="serversUi.yours" components={{ highlight: <span className="mark" /> }} />
            </h2>
            <p className="small">
              {t('serversUi.manageHint')}
            </p>
          </div>
          <span className="spacer" />
          <Link to="/link" className="button button-primary button-sm">
            <Plus size={16} /> {t('serversUi.linkNode')}
          </Link>
        </div>
      </header>

      {/* Quick Link Command Banner */}
      <section className="panel">
        <div className="panel-body">
          <div className="row" style={{ flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <span className="ac-icon">
              <Terminal />
            </span>
            <div style={{ flex: '1 1 16rem' }}>
              <strong style={{ display: 'block' }}>
                {t('serversUi.quickLink')}
              </strong>
              <span className="small">
                <Trans i18nKey="serversUi.quickLinkHelp" components={{ code: <code /> }} />
              </span>
            </div>
            <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="button button-sm"
                onClick={() => handleCopyCommand('pumpkin')}
              >
                {copiedCmd === 'pumpkin' ? <Check size={14} /> : <Copy size={14} />}
                {copiedCmd === 'pumpkin' ? t('plugin.copied') : t('serversUi.copyPumpkin')}
              </button>
              <button
                type="button"
                className="button button-sm"
                onClick={() => handleCopyCommand('vine')}
              >
                {copiedCmd === 'vine' ? <Check size={14} /> : <GitFork size={14} />}
                {copiedCmd === 'vine' ? t('plugin.copied') : t('serversUi.copyVine')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {loadingList ? (
        <div className="panel">
          <div className="panel-body" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
            <span className="loading" />
            <p className="small" style={{ marginTop: '0.75rem' }}>
              {t('serversUi.loadingNetwork')}
            </p>
          </div>
        </div>
      ) : servers.length === 0 ? (
        <div className="panel">
          <div className="blank">
            <Server size={32} style={{ opacity: 0.6 }} />
            <p className="h2">
              <Trans i18nKey="serversUi.noServers" components={{ highlight: <span className="mark" /> }} />
            </p>
            <p className="small">
              <Trans i18nKey="serversUi.noServersHint" components={{ code: <code /> }} />
            </p>
            <Link to="/link" className="button button-primary">
              {t('serversUi.linkEither')}
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Interactive Network Topology Tree / Node Graph (shown whenever a Vine proxy or route exists) */}
          <ServerTopologyGraph
            servers={servers}
            edges={topologyEdges}
            unlinkedBackends={unlinkedBackends}
            selectedId={selectedId}
            onSelectServer={handleSelectServer}
            onConnectServer={handleConnectServer}
            onDisconnectServer={handleDisconnectServer}
          />

          {/* Server & Proxy Selector Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(17rem, 1fr))',
              gap: '0.75rem',
            }}
          >
            {servers.map((srv) => {
              const isSelected = srv.id === selectedId;
              const isVine = srv.serverType === 'vine';
              const accentColor = isVine ? 'var(--success)' : 'var(--pumpkin)';
              return (
                <div
                  key={srv.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectServer(srv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectServer(srv.id);
                    }
                  }}
                  className="panel"
                  style={{
                    cursor: 'pointer',
                    borderColor: isSelected ? accentColor : undefined,
                    boxShadow: isSelected ? `0 0 0 1px ${accentColor}` : undefined,
                    padding: '1rem',
                  }}
                >
                  <div className="row" style={{ alignItems: 'center', gap: '0.5rem' }}>
                    <span
                      className="dot"
                      style={{
                        background: srv.isOnline ? 'var(--success)' : 'var(--muted)',
                      }}
                    />
                    <strong
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {srv.displayName}
                    </strong>
                    <span className="spacer" />
                    {isVine && (
                      <span className="sticker sticker-sm ac-sticker-vine">Vine</span>
                    )}
                    <span className={`sticker sticker-sm ${srv.isOnline ? 'sticker-success' : ''}`}>
                      {srv.isOnline ? t('serversUi.online') : t('serversUi.offline')}
                    </span>
                  </div>

                  <div className="row small" style={{ marginTop: '0.65rem', gap: '0.75rem' }}>
                    <span>
                      <Users size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                      <strong>{srv.onlinePlayers}</strong>/{srv.maxPlayers}
                    </span>
                    <span>
                      <HardDrive size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                      {formatMemory(srv.ramAllocatedMb)}
                    </span>
                    <span className="spacer" />
                    <span className="muted">
                      {srv.minecraftVersion
                        ? `MC ${srv.minecraftVersion}`
                        : isVine
                          ? `Vine ${srv.serverVersion || ''}`.trim()
                          : srv.serverVersion || 'Pumpkin'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Server Telemetry Dashboard */}
          {activeServer && (
            <>
            <section className="panel">
              <header className="panel-head">
                <div
                  className="row"
                  style={{ width: '100%', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    {renamingId === activeServer.id ? (
                      <div className="row" style={{ gap: '0.4rem' }}>
                        <input
                          className="input"
                          style={{ height: '2rem', width: '14rem' }}
                          aria-label={t('serversUi.displayName')}
                          value={renameValue}
                          maxLength={64}
                          onChange={(e) => setRenameValue(e.target.value)}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="button button-primary button-sm"
                          aria-label={t('common.save')}
                          onClick={() => void handleSaveRename(activeServer.id)}
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          className="button button-sm"
                          aria-label={t('common.cancel')}
                          onClick={() => setRenamingId(null)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <>
                        {activeServer.serverType === 'vine' && (
                          <span className="sticker sticker-sm ac-sticker-vine">
                            <GitFork size={12} style={{ marginRight: 4 }} /> {t('serversUi.vineProxy')}
                          </span>
                        )}
                        <h3 className="h3" style={{ margin: 0 }}>
                          {activeServer.displayName}
                        </h3>
                        <button
                          type="button"
                          className="button button-icon button-sm"
                          title={t('serversUi.rename')}
                          onClick={() => {
                            setRenamingId(activeServer.id);
                            setRenameValue(activeServer.displayName);
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                      </>
                    )}
                    <span className="small muted">
                      {t('serversUi.lastPing', { time: relativeServerTime(activeServer.lastPing, t) })}
                    </span>
                  </div>

                  <span className="spacer" />

                  <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div className="segmented" role="group" aria-label={t('serversUi.timeRange')}>
                      {(['24h', '7d', '30d'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          className="st-an-cap"
                          aria-pressed={range === r}
                          onClick={() => setRange(r)}
                        >
                          {rangeLabels[r].toUpperCase()}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="button button-icon button-sm"
                      title={t('serversUi.refresh')}
                      onClick={() => {
                        void loadServers();
                        void loadDetail(activeServer.id, range);
                      }}
                    >
                      <RefreshCw size={14} />
                    </button>

                    {confirmUnlinkId === activeServer.id ? (
                      <div className="row" style={{ gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="button button-danger button-sm"
                          onClick={() => void handleUnlink(activeServer.id)}
                        >
                          {t('serversUi.confirmUnlink')}
                        </button>
                        <button
                          type="button"
                          className="button button-sm"
                          onClick={() => setConfirmUnlinkId(null)}
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="button button-sm"
                        onClick={() => setConfirmUnlinkId(activeServer.id)}
                        title={t('serversUi.unlinkServer')}
                      >
                        <Trash2 size={14} /> {t('serversUi.unlink')}
                      </button>
                    )}
                  </div>
                </div>
              </header>

              <div className="panel-body stack">
                {!activeServer.hasTelemetry && (
                  <div className="notice">
                    <span className="mark-box">
                      <Activity />
                    </span>
                    <p className="notice-text">
                      <Trans
                        i18nKey="serversUi.waiting"
                        values={{ nodeName, configFile }}
                        components={{ code: <code /> }}
                      />
                    </p>
                  </div>
                )}

                {/* KPI Metrics Grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(12.5rem, 1fr))',
                    gap: '0.75rem',
                  }}
                >
                  <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                    <span className="label">
                      <Users size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      {t('serversUi.playersOnline')}
                    </span>
                    <div className="h2" style={{ marginTop: '0.35rem' }}>
                      {activeServer.onlinePlayers}{' '}
                      <span className="small muted">/ {activeServer.maxPlayers}</span>
                    </div>
                    <span className="small muted">
                      {t('serversUi.stats', {
                        range: rangeLabel,
                        peak: detail?.peakPlayers ?? activeServer.onlinePlayers,
                        avg: detail?.avgPlayers ?? activeServer.onlinePlayers,
                      })}
                      {breakdown && breakdown.uniquePlayers > 0
                        ? t('serversUi.unique', { total: breakdown.uniquePlayers.toLocaleString(i18n.language) })
                        : ''}
                    </span>
                  </div>

                  <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                    <span className="label">
                      <HardDrive size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      {t('serversUi.memory')}
                    </span>
                    <div className="h2" style={{ marginTop: '0.35rem' }}>
                      {formatMemory(activeServer.ramAllocatedMb)}
                      {activeServer.totalRamMb ? (
                        <span className="small muted"> / {formatMemory(activeServer.totalRamMb)}</span>
                      ) : null}
                    </div>
                    <span className="small muted">
                      {ramPct != null ? t('serversUi.usage', { percent: ramPct }) : t('serversUi.reported')}
                    </span>
                  </div>

                  <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                    <span className="label">
                      <Cpu size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      {t('serversUi.hardware')}
                    </span>
                    <div
                      style={{
                        marginTop: '0.35rem',
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={activeServer.cpuModel || undefined}
                    >
                      {activeServer.cpuModel || t('serversUi.unknownCpu')}
                    </div>
                    <span className="small muted">
                      {[
                        activeServer.cpuCores ? t('serversUi.cores', { cores: activeServer.cpuCores }) : null,
                        activeServer.os,
                        activeServer.arch,
                      ]
                        .filter(Boolean)
                        .join(' • ') || '—'}
                    </span>
                  </div>

                  <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                    <span className="label">
                      <ShieldCheck size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      {t('serversUi.runtimeRegion')}
                    </span>
                    <div style={{ marginTop: '0.35rem', fontWeight: 600 }}>
                      {activeServer.serverType === 'vine' ? 'Vine' : 'Pumpkin'}{' '}
                      {activeServer.serverVersion || ''}
                    </div>
                    <span className="small muted">
                      {[
                        activeServer.minecraftVersion ? `MC ${activeServer.minecraftVersion}` : null,
                        activeServer.onlineMode === true
                          ? t('serversUi.onlineMode')
                          : activeServer.onlineMode === false
                            ? t('serversUi.offlineMode')
                            : null,
                        regionName(activeServer, i18n.language),
                      ]
                        .filter(Boolean)
                        .join(' • ') || '—'}
                    </span>
                  </div>
                </div>

                {/* Historical Charts */}
                {loadingDetail && !detail ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                    <span className="loading" />
                  </div>
                ) : chartData.length > 0 ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(19rem, 100%), 1fr))',
                      gap: '1rem',
                    }}
                  >
                    <div className="panel" style={{ padding: '1rem' }}>
                      <div className="row" style={{ marginBottom: '0.75rem' }}>
                        <span className="label">{t('serversUi.playerChart', { range: rangeLabel.toUpperCase() })}</span>
                      </div>
                      <div style={{ width: '100%', height: 200 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                            <XAxis dataKey="label" stroke="var(--muted)" fontSize={11} />
                            <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} width={32} />
                            <Tooltip
                              contentStyle={{
                                background: 'var(--surface)',
                                border: '1px solid var(--line-2)',
                                borderRadius: 8,
                                fontSize: 12,
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="onlinePlayers"
                              name={t('serversUi.players')}
                              stroke="var(--pumpkin)"
                              fill="var(--pumpkin)"
                              fillOpacity={0.2}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="panel" style={{ padding: '1rem' }}>
                      <div className="row" style={{ marginBottom: '0.75rem' }}>
                        <span className="label">{t('serversUi.ramChart', { range: rangeLabel.toUpperCase() })}</span>
                      </div>
                      <div style={{ width: '100%', height: 200 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                            <XAxis dataKey="label" stroke="var(--muted)" fontSize={11} />
                            <YAxis stroke="var(--muted)" fontSize={11} width={38} />
                            <Tooltip
                              contentStyle={{
                                background: 'var(--surface)',
                                border: '1px solid var(--line-2)',
                                borderRadius: 8,
                                fontSize: 12,
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="ramGb"
                              name={t('serversUi.memoryGb')}
                              stroke="#38bdf8"
                              fill="#38bdf8"
                              fillOpacity={0.18}
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="small muted">
                    {t('serversUi.trendsHint')}
                  </p>
                )}

                {/* Player Engagement, Retention & Concurrency */}
                {detail?.playerAnalytics && (() => {
                  const pa = detail.playerAnalytics;
                  const shortWeekdays = weekdays('short');
                  const longWeekdays = weekdays('long');
                  const stickiness =
                    pa.mau > 0 ? Math.min(100, Math.round((pa.dau / pa.mau) * 1000) / 10) : null;

                  const nvrChartData = pa.newVsReturning.map((pt) => {
                    const d = new Date(pt.timestamp);
                    const label =
                      pa.bucketUnit === 'hour'
                        ? d.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
                        : d.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
                    return {
                      label,
                      newPlayers: pt.newPlayers,
                      returningPlayers: pt.returningPlayers,
                    };
                  });

                  // Shift UTC (dayOfWeek 0=Mon..6=Sun, hourUtc 0..23) into viewer's local timezone
                  const tzOffsetHours = -Math.round(new Date().getTimezoneOffset() / 60);
                  const tzName =
                    typeof Intl !== 'undefined'
                      ? Intl.DateTimeFormat().resolvedOptions().timeZone
                      : t('serversUi.local');
                  const localGrid: { peak: number; avg: number }[][] = Array.from(
                    { length: 7 },
                    () => Array.from({ length: 24 }, () => ({ peak: 0, avg: 0 })),
                  );
                  let maxHeatmapPeak = 0;
                  let bestSlot: { day: number; hour: number; peak: number; avg: number } | null =
                    null;

                  for (const cell of pa.peakHeatmap) {
                    const totalHours = cell.dayOfWeek * 24 + cell.hourUtc + tzOffsetHours;
                    const wrapped = ((totalHours % 168) + 168) % 168;
                    const localDay = Math.floor(wrapped / 24);
                    const localHour = wrapped % 24;
                    const target = localGrid[localDay][localHour];
                    if (cell.peakPlayers >= target.peak) {
                      target.peak = cell.peakPlayers;
                      target.avg = cell.avgPlayers;
                    }
                    if (target.peak > maxHeatmapPeak) {
                      maxHeatmapPeak = target.peak;
                    }
                    if (
                      target.peak > 0 &&
                      (!bestSlot ||
                        target.peak > bestSlot.peak ||
                        (target.peak === bestSlot.peak && target.avg > bestSlot.avg))
                    ) {
                      bestSlot = {
                        day: localDay,
                        hour: localHour,
                        peak: target.peak,
                        avg: target.avg,
                      };
                    }
                  }

                  const bouncePct = pa.bounceRate.percentage;
                  const bounceTone =
                    bouncePct == null
                      ? 'var(--fg)'
                      : bouncePct <= 25
                        ? 'var(--success, #22c55e)'
                        : bouncePct <= 50
                          ? '#f59e0b'
                          : 'var(--danger, #ef4444)';

                  return (
                    <div className="stack" style={{ '--gap': '1rem' } as React.CSSProperties}>
                      <div
                        className="row"
                        style={{ gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}
                      >
                        <h4 className="h3" style={{ margin: 0 }}>
                          {t('serversUi.audience')}
                        </h4>
                        {stickiness != null && (
                          <span className="sticker sticker-sm">
                            {t('serversUi.stickiness', { value: stickiness.toFixed(1) })}
                          </span>
                        )}
                      </div>

                      {/* Top 4 KPI Cards: DAU/WAU/MAU, Bounce Rate, Session Duration, D1/D7/D30 Retention */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(14.5rem, 1fr))',
                          gap: '0.75rem',
                        }}
                      >
                        <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                          <span className="label">{t('serversUi.activeUnique')}</span>
                          <div className="ac-player-metrics">
                            <div>
                              <div className="h3" style={{ margin: 0 }}>
                                {pa.dau.toLocaleString(i18n.language)}
                              </div>
                              <span className="small muted mono">{t('serversUi.dau')}</span>
                            </div>
                            <div>
                              <div className="h3" style={{ margin: 0 }}>
                                {pa.wau.toLocaleString(i18n.language)}
                              </div>
                              <span className="small muted mono">{t('serversUi.wau')}</span>
                            </div>
                            <div>
                              <div className="h3" style={{ margin: 0 }}>
                                {pa.mau.toLocaleString(i18n.language)}
                              </div>
                              <span className="small muted mono">{t('serversUi.mau')}</span>
                            </div>
                          </div>
                        </div>

                        <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                          <span className="label">{t('serversUi.bounceRate')}</span>
                          <div
                            className="h2"
                            style={{ marginTop: '0.35rem', color: bounceTone }}
                          >
                            {bouncePct != null ? `${bouncePct.toFixed(1)}%` : '—'}
                          </div>
                          <span className="small muted">
                            {pa.bounceRate.firstTimeJoins > 0
                              ? t('serversUi.bounced', {
                                left: pa.bounceRate.bouncedPlayers.toLocaleString(i18n.language),
                                total: pa.bounceRate.firstTimeJoins.toLocaleString(i18n.language),
                                range: rangeLabel,
                              })
                              : t('serversUi.noJoins', { range: rangeLabel })}
                          </span>
                        </div>

                        <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                          <span className="label">{t('serversUi.duration', { range: rangeLabel.toUpperCase() })}</span>
                          <div className="h2" style={{ marginTop: '0.35rem' }}>
                            {formatDuration(pa.playtime.avgSessionSecs)}{' '}
                            <span className="small muted">{t('serversUi.average')}</span>
                          </div>
                          <span className="small muted">
                            <Trans
                              i18nKey="serversUi.median"
                              values={{ duration: formatDuration(pa.playtime.medianSessionSecs) }}
                              components={{ strong: <strong /> }}
                            />{' • '}
                            {pa.playtime.totalSessions === 1
                              ? t('serversUi.oneSession')
                              : t('serversUi.manySessions', { total: pa.playtime.totalSessions.toLocaleString(i18n.language) })}
                          </span>
                        </div>

                        <div className="panel" style={{ padding: '0.9rem 1rem' }}>
                          <span className="label">{t('serversUi.retention')}</span>
                          <div className="ac-player-metrics">
                            {(
                              [
                                { label: 'D1', cohort: pa.retention.d1 },
                                { label: 'D7', cohort: pa.retention.d7 },
                                { label: 'D30', cohort: pa.retention.d30 },
                              ] as const
                            ).map(({ label, cohort }) => (
                              <div
                                key={label}
                                title={
                                  cohort.eligible > 0
                                    ? t('serversUi.retained', { returned: cohort.retained, eligible: cohort.eligible })
                                    : t('serversUi.pending', { days: label.slice(1) })
                                }
                              >
                                <div className="h3" style={{ margin: 0 }}>
                                  {cohort.percentage != null
                                    ? `${cohort.percentage.toFixed(0)}%`
                                    : '—'}
                                </div>
                                <span className="small muted mono">
                                  {t('serversUi.retentionDay', { day: label.slice(1) })}{' '}
                                  {cohort.eligible > 0
                                    ? `(${cohort.retained}/${cohort.eligible})`
                                    : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* New vs. Returning Chart + Playtime Tiers */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(min(18rem, 100%), 1fr))',
                          gap: '0.85rem',
                        }}
                      >
                        <div className="panel" style={{ padding: '1rem' }}>
                          <div
                            className="row"
                            style={{
                              marginBottom: '0.75rem',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.4rem',
                            }}
                          >
                            <span className="label">
                              {pa.bucketUnit === 'hour' ? t('serversUi.hourCompare') : t('serversUi.dayCompare')}
                            </span>
                            <span className="small muted mono">{rangeLabel.toUpperCase()}</span>
                          </div>
                          {nvrChartData.length > 0 ? (
                            <div style={{ width: '100%', height: 210 }}>
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={nvrChartData}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                                  <XAxis dataKey="label" stroke="var(--muted)" fontSize={11} />
                                  <YAxis
                                    stroke="var(--muted)"
                                    fontSize={11}
                                    width={34}
                                    allowDecimals={false}
                                  />
                                  <Tooltip
                                    contentStyle={{
                                      background: 'var(--surface)',
                                      border: '1px solid var(--line-2)',
                                      borderRadius: 8,
                                      fontSize: 12,
                                    }}
                                  />
                                  <Legend wrapperStyle={{ fontSize: 12 }} />
                                  <Bar
                                    dataKey="returningPlayers"
                                    name={t('serversUi.returning')}
                                    stackId="players"
                                    fill="var(--pumpkin)"
                                  />
                                  <Bar
                                    dataKey="newPlayers"
                                    name={t('serversUi.newPlayers')}
                                    stackId="players"
                                    fill="#22c55e"
                                  />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          ) : (
                            <p className="small muted" style={{ margin: '2rem 0' }}>
                              {t('serversUi.returningHint')}
                            </p>
                          )}
                        </div>

                        <div className="panel" style={{ padding: '1rem' }}>
                          <div
                            className="row"
                            style={{
                              marginBottom: '0.75rem',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.4rem',
                            }}
                          >
                            <span className="label">{t('serversUi.tiers', { range: rangeLabel.toUpperCase() })}</span>
                            <span className="small muted">{t('serversUi.cumulative')}</span>
                          </div>
                          {pa.playtime.tiers.length > 0 ? (
                            <div
                              className="stack"
                              style={{ '--gap': '0.85rem', marginTop: '0.5rem' } as React.CSSProperties}
                            >
                              {pa.playtime.tiers.map((tier) => (
                                <div key={tier.label}>
                                  <div
                                    className="row small"
                                    style={{ justifyContent: 'space-between', marginBottom: 4 }}
                                  >
                                    <strong>
                                      {tier.label.startsWith('Casual') ? tierLabels.Casual
                                        : tier.label.startsWith('Regular') ? tierLabels.Regular
                                        : tier.label.startsWith('Core') ? tierLabels.Core
                                        : tier.label}
                                    </strong>
                                    <span className="muted mono">
                                      {t('serversUi.playerShare', {
                                        total: tier.count.toLocaleString(i18n.language),
                                        share: tier.percentage.toFixed(1),
                                      })}
                                    </span>
                                  </div>
                                  <div
                                    style={{
                                      height: 8,
                                      background: 'var(--sunk)',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    <div
                                      style={{
                                        height: '100%',
                                        width: `${Math.min(100, Math.max(tier.count > 0 ? 3 : 0, tier.percentage))}%`,
                                        background: 'var(--pumpkin)',
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="small muted" style={{ margin: '2rem 0' }}>
                              {t('serversUi.tierHint')}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 7x24 Peak Concurrency Heatmap */}
                      <div className="panel" style={{ padding: '1rem' }}>
                        <div
                          className="row"
                          style={{
                            marginBottom: '0.75rem',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.5rem',
                          }}
                        >
                          <div>
                            <span className="label" style={{ display: 'block' }}>
                              {t('serversUi.heatmap')}
                            </span>
                            <span className="small muted">
                              {t('serversUi.timezone', { zone: tzName })}
                            </span>
                          </div>
                          {bestSlot && (
                            <span className="tag tag-pumpkin">
                              {t('serversUi.bestSlot', {
                                day: longWeekdays[bestSlot.day],
                                hour: String(bestSlot.hour).padStart(2, '0'),
                                peak: bestSlot.peak,
                              })}
                            </span>
                          )}
                        </div>

                        <div className="scroll-x">
                          <div style={{ minWidth: 540 }}>
                            {/* Hour Labels */}
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '2.6rem repeat(24, minmax(18px, 1fr))',
                                gap: 3,
                                marginBottom: 4,
                              }}
                            >
                              <span />
                              {Array.from({ length: 24 }, (_, hr) => (
                                <span
                                  key={hr}
                                  className="mono muted"
                                  style={{
                                    fontSize: 10,
                                    textAlign: 'center',
                                    opacity: hr % 3 === 0 ? 1 : 0.45,
                                  }}
                                >
                                  {hr % 3 === 0 ? String(hr).padStart(2, '0') : '·'}
                                </span>
                              ))}
                            </div>

                            {/* 7 Day Rows */}
                            <div className="stack" style={{ '--gap': '3px' } as React.CSSProperties}>
                              {shortWeekdays.map((dayLabel, dayIdx) => (
                                <div
                                  key={dayLabel}
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: '2.6rem repeat(24, minmax(18px, 1fr))',
                                    gap: 3,
                                    alignItems: 'center',
                                  }}
                                >
                                  <span className="small muted mono" style={{ fontSize: 11 }}>
                                    {dayLabel}
                                  </span>
                                  {localGrid[dayIdx].map((slot, hr) => {
                                    const ratio =
                                      maxHeatmapPeak > 0 ? slot.peak / maxHeatmapPeak : 0;
                                    const alpha =
                                      slot.peak > 0
                                        ? (0.18 + ratio * 0.82).toFixed(2)
                                        : '0';
                                    return (
                                      <div
                                        key={hr}
                                        title={t('serversUi.slotDetail', {
                                          day: longWeekdays[dayIdx],
                                          hour: String(hr).padStart(2, '0'),
                                          peak: slot.peak,
                                          avg: slot.avg.toFixed(1),
                                        })}
                                        style={{
                                          height: 18,
                                          borderRadius: 2,
                                          background:
                                            slot.peak > 0
                                              ? `rgba(249, 115, 22, ${alpha})`
                                              : 'var(--sunk)',
                                          border:
                                            bestSlot &&
                                            bestSlot.day === dayIdx &&
                                            bestSlot.hour === hr
                                              ? '1px solid var(--fg)'
                                              : '1px solid transparent',
                                        }}
                                      />
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Player Breakdown */}
                <div>
                  <div
                    className="row"
                    style={{
                      marginBottom: '0.6rem',
                      gap: '0.6rem',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                    }}
                  >
                    <h4 className="h3" style={{ margin: 0 }}>
                      {t('serversUi.breakdown', { range: rangeLabel.toUpperCase() })}
                    </h4>
                    {breakdown && breakdown.uniquePlayers > 0 && (
                      <span className="sticker sticker-sm">
                        {breakdown.uniquePlayers === 1
                          ? t('serversUi.oneUnique')
                          : t('serversUi.manyUnique', { total: breakdown.uniquePlayers.toLocaleString(i18n.language) })}
                      </span>
                    )}
                  </div>

                  {breakdown && breakdown.uniquePlayers > 0 ? (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(14.5rem, 1fr))',
                        gap: '0.75rem',
                      }}
                    >
                      {(
                        [
                          { title: t('serversUi.editions'), items: playerRows('editions') },
                          { title: t('serversUi.brands'), items: playerRows('clientBrands') },
                          { title: t('serversUi.locales'), items: playerRows('locales') },
                          { title: t('serversUi.distances'), items: playerRows('viewDistances') },
                        ] as const
                      ).map((group) => (
                        <div key={group.title} className="panel" style={{ padding: '0.9rem 1rem' }}>
                          <span className="label" style={{ display: 'block', marginBottom: '0.65rem' }}>
                            {group.title}
                          </span>
                          {group.items.length > 0 ? (
                            <div className="stack" style={{ '--gap': '0.5rem' } as React.CSSProperties}>
                              {group.items.map((item) => (
                                <div key={item.label}>
                                  <div
                                    className="row small"
                                    style={{ justifyContent: 'space-between', marginBottom: 3 }}
                                  >
                                    <span
                                      style={{
                                        fontWeight: 600,
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                      }}
                                      title={item.display}
                                    >
                                      {item.display}
                                    </span>
                                    <span className="muted mono" style={{ flexShrink: 0 }}>
                                      {item.count.toLocaleString(i18n.language)} ({item.percentage.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)
                                    </span>
                                  </div>
                                  <div
                                    style={{
                                      height: 5,
                                      background: 'var(--sunk)',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    <div
                                      style={{
                                        height: '100%',
                                        width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                                        background: 'var(--pumpkin)',
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="small muted">{t('serversUi.noData')}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="small muted">
                      {t('serversUi.breakdownHint')}
                    </p>
                  )}
                </div>

                {/* Active Plugins List */}
                <div>
                  <h4 className="h3" style={{ marginBottom: '0.6rem' }}>
                    {t('serversUi.plugins', { total: detail?.plugins.length ?? activeServer.pluginsCount })}
                  </h4>
                  {detail && detail.plugins.length > 0 ? (
                    <div className="scroll-x">
                      <table className="ledger">
                        <thead>
                          <tr>
                            <th>{t('serversUi.plugin')}</th>
                            <th>{t('plugin.version')}</th>
                            <th>{t('serversUi.runtime')}</th>
                            <th className="end">{t('serversUi.marketplace')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.plugins.map((pl, idx) => {
                            const marketPath = pl.marketPluginId
                              ? getPluginUrl({
                                  id: pl.marketPluginId,
                                  public_id: pl.marketPublicId || undefined,
                                  name: pl.name,
                                })
                              : null;

                            return (
                              <tr key={`${pl.name}-${idx}`}>
                                <td>
                                  <strong>{pl.name}</strong>
                                </td>
                                <td>
                                  <code>{pl.version || '—'}</code>
                                </td>
                                <td>
                                  {pl.language ? (
                                    <span className="sticker sticker-sm">{pluginLanguageLabel(pl.language, t)}</span>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                                <td className="end">
                                  {marketPath ? (
                                    IS_ACCOUNTS_SURFACE ? (
                                      <a
                                        href={getMarketUrl(marketPath)}
                                        className="link link-pumpkin small"
                                      >
                                        {t('serversUi.viewMarket')} <ExternalLink size={12} />
                                      </a>
                                    ) : (
                                      <Link to={marketPath} className="link link-pumpkin small">
                                        {t('serversUi.viewMarket')}
                                      </Link>
                                    )
                                  ) : (
                                    <span className="small muted">{t('serversUi.custom')}</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="small muted">{t('serversUi.noPlugins')}</p>
                  )}
                </div>

                {/* Plugin Crashes on This Server */}
                <div>
                  <h4 className="h3" style={{ marginBottom: '0.6rem' }}>
                    {t('serversUi.recentCrashes')}
                  </h4>
                  {detail && detail.crashes.length > 0 ? (
                    <div className="scroll-x">
                      <table className="ledger">
                        <thead>
                          <tr>
                            <th>{t('serversUi.plugin')}</th>
                            <th>{t('serversUi.trap')}</th>
                            <th>{t('serversUi.status')}</th>
                            <th className="end">{t('serversUi.hits')}</th>
                            <th className="end">{t('serversUi.lastSeen')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.crashes.map((cr) => (
                            <tr key={cr.crashGroupId}>
                              <td>
                                <strong>{cr.pluginName}</strong>{' '}
                                <span className="small muted">v{cr.pluginVersion}</span>
                              </td>
                              <td>
                                <code>{cr.trapCode}</code>:{' '}
                                <span className="small">{cr.errorMessage}</span>
                              </td>
                              <td>
                                <span
                                  className={`sticker sticker-sm ${
                                    cr.status === 'resolved' ? 'sticker-success' : ''
                                  }`}
                                >
                                  {cr.status === 'open' || cr.status === 'resolved' || cr.status === 'ignored'
                                    ? t(`studio.crashes.status_${cr.status}`)
                                    : cr.status}
                                </span>
                              </td>
                              <td className="end">{cr.occurrences}</td>
                              <td className="end small muted">
                                {relativeServerTime(cr.lastSeen, t)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="notice notice-success">
                      <span className="mark-box mark-box-success">
                        <Check />
                      </span>
                      <p className="notice-text">
                        {t('serversUi.noCrashes')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Ed25519 Server Public Key Footer */}
                <div
                  className="row small"
                  style={{
                    paddingTop: '0.75rem',
                    borderTop: '1px solid var(--line)',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                  }}
                >
                  <span className="muted">
                    <AlertTriangle size={13} style={{ display: 'none' }} />
                    {t('serversUi.publicKey')}
                  </span>
                  <code style={{ wordBreak: 'break-all' }}>{activeServer.serverPublicKey}</code>
                  <span className="spacer" />
                  <button
                    type="button"
                    className="button button-sm"
                    onClick={() => handleCopyKey(activeServer.serverPublicKey)}
                  >
                    {copiedKey ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey ? t('serversUi.copied') : t('serversUi.copyKey')}
                  </button>
                </div>
              </div>
            </section>

            {/* Public Server Directory Listing Editor */}
            <section className="panel">
              <header className="panel-head">
                <div
                  className="row"
                  style={{ width: '100%', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
                >
                  <div className="row" style={{ gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Globe size={18} className="pumpkin" />
                    <h3 className="h3" style={{ margin: 0 }}>
                      {t('serversUi.publicList')}
                    </h3>
                    {listing?.isListed && listing.moderationStatus === 'active' ? (
                      <span className="sticker sticker-sm sticker-success">{t('serversUi.listed')}</span>
                    ) : listing?.moderationStatus === 'hidden' ? (
                      <span className="tag tag-warning">{t('serversUi.hidden')}</span>
                    ) : listing?.moderationStatus === 'banned' ? (
                      <span className="tag tag-danger">{t('serversUi.banned')}</span>
                    ) : (
                      <span className="sticker sticker-sm">{t('serversUi.unlisted')}</span>
                    )}
                    {listing && listing.upvotesCount > 0 && (
                      <span className="tag tag-pumpkin">
                        <ArrowBigUp size={13} /> {t('serversUi.upvoteTotal', { total: listing.upvotesCount.toLocaleString(i18n.language) })}
                      </span>
                    )}
                  </div>

                  <span className="spacer" />

                  <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    {listing?.isListed &&
                      listing.publicId &&
                      listing.moderationStatus === 'active' &&
                      (IS_ACCOUNTS_SURFACE || sso ? (
                        <a
                          href={getServerDetailUrl(listing.publicId, listing.slug)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="button button-sm"
                        >
                          {t('serversUi.publicPage')} <ExternalLink size={13} />
                        </a>
                      ) : (
                        <Link
                          to={getServerDetailUrl(listing.publicId, listing.slug)}
                          className="button button-sm"
                        >
                          {t('serversUi.publicPage')} <ExternalLink size={13} />
                        </Link>
                      ))}
                    <a
                      href={getServersUrl('/')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button button-ghost button-sm"
                    >
                      servers.pumpkinmc.org <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              </header>

              <div className="panel-body">
                {loadingListing && !listing ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                    <span className="loading" />
                  </div>
                ) : (
                  <form onSubmit={handleSaveListing} className="stack">
                    {listing?.moderationStatus === 'banned' && (
                      <div className="notice notice-danger">
                        <span className="mark-box mark-box-danger">
                          <AlertTriangle />
                        </span>
                        <div className="stack" style={{ '--gap': '2px' } as React.CSSProperties}>
                          <strong>{t('serversUi.bannedHint')}</strong>
                          {listing.moderationReason && (
                            <span className="small">{t('serversUi.reason', { reason: listing.moderationReason })}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {listing?.moderationStatus === 'hidden' && (
                      <div className="notice notice-warning">
                        <span className="mark-box mark-box-warning">
                          <AlertTriangle />
                        </span>
                        <div className="stack" style={{ '--gap': '2px' } as React.CSSProperties}>
                          <strong>{t('serversUi.hiddenHint')}</strong>
                          {listing.moderationReason && (
                            <span className="small">{t('serversUi.reason', { reason: listing.moderationReason })}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {!activeServer.isOnline && (
                      <div className="notice">
                        <span className="mark-box">
                          <Activity />
                        </span>
                        <p className="notice-text">
                          <Trans
                            i18nKey="serversUi.publishHint"
                            values={{ nodeName, configFile }}
                            components={{ strong: <strong />, code: <code /> }}
                          />
                        </p>
                      </div>
                    )}

                    {/* Server Icon + Visibility Toggle Row */}
                    <div
                      className="row"
                      style={{
                        gap: '1.25rem',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        paddingBottom: '1rem',
                        borderBottom: '1px solid var(--line)',
                      }}
                    >
                      <div className="row" style={{ gap: '0.85rem', alignItems: 'center' }}>
                        <div
                          style={{
                            width: 68,
                            height: 68,
                            border: '2px solid var(--line-2)',
                            background: 'var(--sunk)',
                            display: 'grid',
                            placeItems: 'center',
                            overflow: 'hidden',
                            fontWeight: 800,
                            fontSize: '1.5rem',
                            color: 'var(--pumpkin)',
                            flexShrink: 0,
                          }}
                        >
                          {listing?.iconUrl ? (
                            <img
                              src={listing.iconUrl}
                              alt={t('serversUi.icon')}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <ImageIcon size={26} className="muted" />
                          )}
                        </div>

                        <div className="stack" style={{ '--gap': '6px' } as React.CSSProperties}>
                          <span className="field-label" style={{ margin: 0 }}>
                            {t('serversUi.icon')}
                          </span>
                          <div className="row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                            <input
                              ref={iconInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              style={{ display: 'none' }}
                              onChange={handleIconFileChange}
                            />
                            <button
                              type="button"
                              className="button button-sm"
                              disabled={uploadingIcon}
                              onClick={() => iconInputRef.current?.click()}
                            >
                              <Upload size={14} />{' '}
                              {uploadingIcon
                                ? t('serversUi.uploading')
                                : listing?.iconUrl
                                  ? t('serversUi.changeIcon')
                                  : t('serversUi.uploadIcon')}
                            </button>
                            {listing?.iconUrl && (
                              <button
                                type="button"
                                className="button button-ghost button-sm"
                                disabled={uploadingIcon}
                                onClick={handleRemoveIcon}
                              >
                                {t('serversUi.remove')}
                              </button>
                            )}
                          </div>
                          <span className="small muted">{t('serversUi.iconHint')}</span>
                        </div>
                      </div>

                      <span className="spacer" />

                      <label
                        className="panel row"
                        style={{
                          padding: '0.85rem 1rem',
                          gap: '0.75rem',
                          cursor:
                            !activeServer.isOnline ||
                            listing?.moderationStatus === 'banned' ||
                            listing?.moderationStatus === 'hidden'
                              ? 'not-allowed'
                              : 'pointer',
                          opacity:
                            !activeServer.isOnline && !formIsListed
                              ? 0.65
                              : 1,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={formIsListed}
                          disabled={
                            (!activeServer.isOnline && !formIsListed) ||
                            listing?.moderationStatus === 'banned' ||
                            listing?.moderationStatus === 'hidden'
                          }
                          onChange={(e) => setFormIsListed(e.target.checked)}
                        />
                        <div>
                          <strong style={{ display: 'block' }}>
                            {t('serversUi.publish')}
                          </strong>
                          <span className="small muted">
                            {t('serversUi.publicDetails')}
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* Join Addresses */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))',
                        gap: '1rem',
                      }}
                    >
                      <label className="field">
                        <span className="field-label">
                          {t('serversUi.javaAddress')} {formIsListed ? '*' : ''}
                        </span>
                        <span className="control">
                          <input
                            type="text"
                            className="input mono"
                            placeholder="play.example.com"
                            value={formJavaAddress}
                            onChange={(e) => setFormJavaAddress(e.target.value)}
                            required={formIsListed}
                            maxLength={253}
                          />
                        </span>
                        <span className="small muted">
                          {t('serversUi.javaHint')}
                        </span>
                      </label>

                      <label className="field">
                        <span className="field-label">{t('serversUi.bedrockLabel')}</span>
                        <span className="control">
                          <input
                            type="text"
                            className="input mono"
                            placeholder="bedrock.example.com:19132"
                            value={formBedrockAddress}
                            onChange={(e) => setFormBedrockAddress(e.target.value)}
                            maxLength={253}
                          />
                        </span>
                        <span className="small muted">
                          {t('serversUi.bedrockHint')}
                        </span>
                      </label>
                    </div>

                    {/* Tagline */}
                    <label className="field">
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span className="field-label">
                          {t('serversUi.tagline')} {formIsListed ? '*' : ''}
                        </span>
                        <span className="small muted">{formTagline.length}/140</span>
                      </div>
                      <span className="control">
                        <input
                          type="text"
                          className="input"
                          placeholder={t('serversUi.taglineExample')}
                          value={formTagline}
                          onChange={(e) => setFormTagline(e.target.value)}
                          maxLength={140}
                          required={formIsListed}
                        />
                      </span>
                    </label>

                    {/* Categorized Server Tags Picker */}
                    <div className="field">
                      <span className="field-label">{t('serversUi.tagLimit', { limit: MAX_SERVER_TAGS })}</span>
                      <ServerTagPicker
                        value={formTags}
                        onChange={setFormTags}
                        maxTags={MAX_SERVER_TAGS}
                        onMaxReached={() =>
                          onToast?.(
                            t => t('serversUi.tagError', { limit: MAX_SERVER_TAGS }),
                            'error'
                          )
                        }
                      />
                    </div>

                    {/* Full Description */}
                    <label className="field">
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <span className="field-label">{t('serversUi.description')}</span>
                        <span className="small muted">{formDescription.length}/4000</span>
                      </div>
                      <span className="control">
                        <textarea
                          className="input"
                          rows={6}
                          placeholder={t('serversUi.descriptionHint')}
                          value={formDescription}
                          onChange={(e) => setFormDescription(e.target.value)}
                          maxLength={4000}
                        />
                      </span>
                    </label>

                    {/* Community Links */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(16rem, 100%), 1fr))',
                        gap: '1rem',
                      }}
                    >
                      <label className="field">
                        <span className="field-label">{t('serversUi.websiteUrl')}</span>
                        <span className="control">
                          <input
                            type="url"
                            className="input"
                            placeholder="https://example.com"
                            value={formWebsiteUrl}
                            onChange={(e) => setFormWebsiteUrl(e.target.value)}
                            maxLength={255}
                          />
                        </span>
                      </label>

                      <label className="field">
                        <span className="field-label">{t('serversUi.discordUrl')}</span>
                        <span className="control">
                          <input
                            type="url"
                            className="input"
                            placeholder="https://discord.gg/yourserver"
                            value={formDiscordUrl}
                            onChange={(e) => setFormDiscordUrl(e.target.value)}
                            maxLength={255}
                          />
                        </span>
                      </label>
                    </div>

                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="submit"
                        className="button button-primary"
                        disabled={savingListing}
                      >
                        <Save size={15} />{' '}
                        {savingListing
                          ? t('serversUi.saving')
                          : formIsListed
                            ? t('serversUi.savePublish')
                            : t('serversUi.saveDraft')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>
            </>
          )}
        </>
      )}
    </div>
  );
};
