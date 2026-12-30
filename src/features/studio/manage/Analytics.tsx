import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid
} from 'recharts';
import {
  TrendingUp, TrendingDown, Minus, DollarSign,
  Download, MousePointer2, Star, Globe,
  Server, Users, Radio, Cpu, Layers, Activity
} from 'lucide-react';
import { regionName } from '../../../lib/regions';
import { useAnalytics } from '../useAnalytics';
import '../../../styles/studio.css';

type Props = {
  pluginId: number;
  pluginName: string;
};

export function useChartFormatters() {
  const { t, i18n } = useTranslation();
  return React.useMemo(() => {
    const number = new Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 1 });
    const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeZone: 'UTC' });
    return {
      formatValue: number.format,
      formatLabel(label: string) {
        return label.replace(/\bunknown$/i, () => t('studioUi.unknown'));
      },
      formatVersion(version: string) {
        return /^unknown$/i.test(version) ? t('studioUi.unknown') : 'v' + version.replace(/^v/, '');
      },
      formatDate(label: string) {
        if (!label || label === 'Unknown') return t('studioUi.unknown');
        // Daily API buckets already identify a calendar date.
        const time = Date.parse(label);
        return /^\d{4}-\d{2}-\d{2}/.test(label) && Number.isFinite(time) ? date.format(time) : label;
      },
    };
  }, [i18n.language, t]);
}

export const AXIS = { axisLine: false, tickLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } } as const;

export const GRID = <CartesianGrid stroke="var(--line)" vertical={false} />;

export const CURSOR = { stroke: 'var(--fg)', strokeWidth: 1 };

export const ChartTip = ({ active, payload, label }: any) => {
  const { i18n } = useTranslation();
  const { formatDate } = useChartFormatters();
  if (!active || !payload?.length) return null;
  return (
    <div className="st-tip">
      <span className="label label-fg">{formatDate(label)}</span>
      {payload.map((entry: any, index: number) => (
        <span key={index} className="st-tip-row">
          <span className="dot" style={{ background: entry.color }} />
          {entry.name}: {entry.dataKey === 'earnings' ? entry.value.toLocaleString(i18n.language, { style: 'currency', currency: 'EUR' }) : entry.value.toLocaleString(i18n.language)}
        </span>
      ))}
    </div>
  );
};

const MiniChart = ({ data, color, dataKey }: any) => (
  <div className="st-an-spark">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <Line type="linear" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} animationDuration={1000} />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

export const KpiCard = ({ title, value, comparison, icon: Icon, chartData, dataKey }: any) => {
  const trendValue = parseFloat(comparison) || 0;
  const isPositive = trendValue > 0;
  const isNeutral = trendValue === 0;
  const TrendIcon = isNeutral ? Minus : isPositive ? TrendingUp : TrendingDown;

  return (
    <div className="stat">
      <span className="label st-an-label"><Icon />{title}</span>
      <span className="stat-value st-an-value">{value}</span>
      <span className={`stat-delta st-an-delta ${isNeutral ? '' : isPositive ? 'up' : 'down'}`}>
        <TrendIcon />{isNeutral ? '0%' : `${trendValue}%`}
      </span>
      <MiniChart data={chartData} dataKey={dataKey} color={isNeutral ? 'var(--pumpkin)' : isPositive ? 'var(--success)' : 'var(--danger)'} />
    </div>
  );
};

export const RatingBars = ({ summary }: { summary: any }) => {
  const { t, i18n } = useTranslation();
  return (
    <div className="st-an-bars">
      {summary.breakdown?.map((b: any) => {
        const pct = summary.totalReviews > 0 ? (b.count / summary.totalReviews) * 100 : 0;
        return (
          <div key={b.stars}>
            <span className="small">{t('studio.analytics.stars_count', { count: b.stars })}</span>
            <div className="meter meter-pumpkin"><span style={{ width: `${pct}%` }} /></div>
            <span className="small num">{b.count.toLocaleString(i18n.language)}</span>
          </div>
        );
      })}
    </div>
  );
};

const Telemetry = ({ icon: Icon, label, value, hint, text }: any) => (
  <div className="stat">
    <span className="label st-an-label"><Icon />{label}</span>
    <span className={`stat-value st-an-value${text ? ' st-an-text' : ''}`}>{value}</span>
    <span className="small">{hint}</span>
  </div>
);

export const Analytics: React.FC<Props> = ({ pluginId, pluginName }) => {
  const { t, i18n } = useTranslation();
  const { formatDate, formatValue, formatLabel, formatVersion } = useChartFormatters();
  const { processedData, totals, ratingSummary, referrers, telemetry, timeframe, setTimeframe, loading } = useAnalytics(pluginId);
  const timeframes: [string, string][] = [
    ['Today', t('studio.analytics.tf_today')],
    ['7 Days', t('studio.analytics.tf_7d')],
    ['1 Month', t('studio.analytics.tf_1m')],
    ['1 Year', t('studio.analytics.tf_1y')],
    ['Lifetime', t('studio.analytics.tf_lifetime')],
  ];

  if (loading) {
    return (
      <div className="page-loader">
        <span className="status"><span className="loading" />{t('studio.analytics.loading', { name: pluginName })}</span>
      </div>
    );
  }

  return (
    <div className="st-tab">
      <header className="st-head">
        <div className="st-tab-head">
          <h2 className="h1">{t('studio.analytics.title')}</h2>
          <p className="small">{t('studio.analytics.subtitle', { name: pluginName })}</p>
        </div>
        <div className="segmented" role="group" aria-label={t('studio.analytics.title')}>
          {timeframes.map(([tf, label]) => (
            <button key={tf} type="button" aria-pressed={tf === timeframe} onClick={() => setTimeframe(tf)}>{label}</button>
          ))}
        </div>
      </header>

      <div className="stats st-an-stats">
        <KpiCard
          title={t('studio.analytics.kpi_revenue')}
          value={totals.earnings.toLocaleString(i18n.language, { style: 'currency', currency: 'EUR' })}
          comparison={0}
          icon={DollarSign}
          chartData={processedData}
          dataKey="earnings"
        />
        <KpiCard
          title={t('studio.analytics.kpi_downloads')}
          value={totals.downloads.toLocaleString(i18n.language)}
          comparison={0}
          icon={Download}
          chartData={processedData}
          dataKey="downloads"
        />
        <KpiCard
          title={t('studio.analytics.kpi_views')}
          value={totals.views.toLocaleString(i18n.language)}
          comparison={0}
          icon={MousePointer2}
          chartData={processedData}
          dataKey="views"
        />
        <KpiCard
          title={t('studio.analytics.kpi_conversion')}
          value={`${totals.conversionRate || 0}%`}
          comparison={0}
          icon={MousePointer2}
          chartData={processedData}
          dataKey="conversionRate"
        />
        <KpiCard
          title={t('studio.analytics.kpi_avg_rating')}
          value={ratingSummary?.averageRating ? `${ratingSummary.averageRating.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5` : '--'}
          comparison={0}
          icon={Star}
          chartData={processedData}
          dataKey="avgRating"
        />
      </div>

      <section className="panel">
        <div className="panel-head st-an-head">
          <Server className="st-an-icon" />
          <h3 className="h3">{t('studio.analytics.telemetry_title')}</h3>
          <span className="tag tag-solid tag-success">{t('studio.audience.badge')}</span>
        </div>
        <div className="panel-body stack st-an-gap">
          <p className="small">
            {t('studio.analytics.telemetry_desc', { name: pluginName })}
          </p>

          <div className="stats">
            <Telemetry
              icon={Server}
              label={t('studio.analytics.active_servers_24h')}
              value={telemetry?.activeServers24h?.toLocaleString(i18n.language) ?? 0}
              hint={t('studio.analytics.weekly_active_7d', { count: telemetry?.activeServers7d ?? 0 })}
            />
            <Telemetry
              icon={Users}
              label={t('studio.analytics.total_player_reach')}
              value={telemetry?.totalPlayersOnline?.toLocaleString(i18n.language) ?? 0}
              hint={t('studio.analytics.concurrent_players')}
            />
            <Telemetry
              icon={Activity}
              label={t('studio.analytics.peak_24h_players')}
              value={telemetry?.peakPlayers24h?.toLocaleString(i18n.language) ?? 0}
              hint={t('studio.analytics.highest_concurrency')}
            />
            <Telemetry
              icon={Radio}
              label={t('studio.analytics.primary_platform')}
              value={formatLabel(telemetry?.serverTypes?.[0]?.label || 'Pumpkin')}
              hint={telemetry?.serverTypes?.[0]?.percentage ? t('studio.analytics.pct_instances', { pct: telemetry.serverTypes[0].percentage }) : t('studio.analytics.awaiting_heartbeats')}
              text
            />
          </div>

          <div className="st-an-trio">
            <div className="st-an-box">
              <span className="label label-fg st-an-label"><Layers />{t('studio.analytics.version_adoption')}</span>
              {telemetry?.versions && telemetry.versions.length > 0 ? (
                <div className="stack st-an-tight">
                  {telemetry.versions.map((ver, idx) => (
                    <div key={idx} className="st-an-version">
                      <div className="row">
                        <span className="mono">{formatVersion(ver.label)}</span>
                        <span className="spacer" />
                        <span className="small num">{t('studio.analytics.servers_count', { count: ver.count, pct: ver.percentage })}</span>
                      </div>
                      <div className={`meter${idx === 0 ? ' meter-pumpkin' : ''}`}><span style={{ width: `${Math.min(ver.percentage, 100)}%` }} /></div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="small st-an-empty">{t('studio.analytics.awaiting_version_heartbeats')}</p>
              )}
            </div>

            <div className="st-an-box">
              <span className="label label-fg st-an-label"><Cpu />{t('studio.analytics.runtime_env')}</span>

              {telemetry?.serverTypes && telemetry.serverTypes.length > 0 && (
                <div className="stack st-an-tight">
                  <span className="label">{t('studio.analytics.server_software')}</span>
                  <div className="row st-an-tight">
                    {telemetry.serverTypes.map((st, i) => (
                      <span key={i} className="tag tag-fg">{formatLabel(st.label)}: {st.count.toLocaleString(i18n.language)} ({st.percentage}%)</span>
                    ))}
                  </div>
                </div>
              )}

              <div className="stack st-an-tight">
                <span className="label">{t('studio.analytics.mc_versions')}</span>
                {telemetry?.minecraftVersions && telemetry.minecraftVersions.length > 0 ? (
                  <div className="row st-an-tight">
                    {telemetry.minecraftVersions.slice(0, 4).map((mc, i) => (
                      <span key={i} className="tag tag-pumpkin">MC {formatLabel(mc.label)} ({mc.percentage}%)</span>
                    ))}
                  </div>
                ) : (
                  <span className="small">MC 1.21.x</span>
                )}
              </div>

              <div className="stack st-an-tight">
                <span className="label">{t('studio.analytics.host_os')}</span>
                {telemetry?.operatingSystems && telemetry.operatingSystems.length > 0 ? (
                  <div className="row st-an-tight">
                    {telemetry.operatingSystems.slice(0, 3).map((os, i) => (
                      <span key={i} className="tag">{formatLabel(os.label)} ({os.percentage}%)</span>
                    ))}
                  </div>
                ) : (
                  <span className="small">{t('studioUi.bare_metal')}</span>
                )}
              </div>
            </div>

            <div className="st-an-box">
              <span className="label label-fg st-an-label"><Globe />{t('studio.analytics.active_locations')}</span>
              {telemetry?.countries && telemetry.countries.length > 0 ? (
                <dl className="specs st-an-scroll">
                  {telemetry.countries.slice(0, 6).map((c, i) => (
                    <React.Fragment key={i}>
                      <dt className="st-an-clip" title={regionName(c, i18n.language)}>{regionName(c, i18n.language)}</dt>
                      <dd className="small">
                        {t('studio.analytics.locations_row', { servers: c.servers, players: c.players })}
                      </dd>
                    </React.Fragment>
                  ))}
                </dl>
              ) : (
                <p className="small st-an-empty">{t('studio.analytics.awaiting_locations')}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="st-an-split">
        <div className="stack st-an-gap">
          <section className="panel">
            <div className="panel-head st-an-head">
              <TrendingUp className="st-an-icon" />
              <h3 className="h3">{t('studio.analytics.performance_trends')}</h3>
              <span className="spacer" />
              <span className="status small"><span className="dot st-an-dot-fg" />{t('studio.analytics.downloads')}</span>
              <span className="status small"><span className="dot dot-pumpkin" />{t('studio.analytics.revenue_eur')}</span>
            </div>
            <div className="panel-body">
              <div className="st-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={processedData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    {GRID}
                    <XAxis dataKey="date" {...AXIS} tickFormatter={formatDate} dy={8} />
                    <YAxis {...AXIS} tickFormatter={formatValue} />
                    <Tooltip content={<ChartTip />} cursor={CURSOR} />
                    <Area type="linear" dataKey="downloads" name={t('studio.analytics.downloads')} stroke="var(--fg)" strokeWidth={3} fill="var(--fg)" fillOpacity={0.06} />
                    <Area type="linear" dataKey="earnings" name={t('studio.analytics.revenue_eur')} stroke="var(--pumpkin)" strokeWidth={3} fill="var(--pumpkin)" fillOpacity={0.15} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head st-an-head">
              <Star className="st-an-icon" />
              <h3 className="h3">{t('studio.analytics.rating_trend')}</h3>
            </div>
            <div className="panel-body">
              <div className="st-chart st-chart-sm">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={processedData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    {GRID}
                    <XAxis dataKey="date" {...AXIS} tickFormatter={formatDate} dy={8} />
                    <YAxis domain={[1, 5]} {...AXIS} />
                    <Tooltip content={<ChartTip />} cursor={CURSOR} />
                    <Line type="linear" dataKey="avgRating" name={t('studio.analytics.kpi_avg_rating')} stroke="var(--pumpkin)" strokeWidth={3} dot={{ r: 3, fill: 'var(--pumpkin)', strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </div>

        <div className="stack st-an-gap">
          {ratingSummary && (
            <section className="panel">
              <div className="panel-head st-an-head">
                <Star className="st-an-icon" />
                <h3 className="h3">{t('studio.analytics.rating_breakdown')}</h3>
              </div>
              <div className="panel-body stack">
                <div className="st-an-score">
                  <span className="stat-value">{ratingSummary.averageRating.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
                  <span className="small">{t('studio.analytics.customer_reviews_count', { count: ratingSummary.totalReviews })}</span>
                </div>
                <RatingBars summary={ratingSummary} />
              </div>
            </section>
          )}

          <section className="panel">
            <div className="panel-head st-an-head">
              <Globe className="st-an-icon" />
              <h3 className="h3">{t('studio.analytics.traffic_sources')}</h3>
            </div>
            <div className="panel-body">
              {referrers && referrers.length > 0 ? (
                <ul className="st-an-list">
                  {referrers.map((r: any, idx: number) => (
                    <li key={idx}>
                      <span className="st-an-clip">
                        <strong>{r.referrer === 'Direct / Bookmark' ? t('studioUi.direct_bookmark') : r.referrer}</strong>
                        <span className="ledger-sub">{t('studio.analytics.views_downloads', { views: r.views, downloads: r.downloads })}</span>
                      </span>
                      <span className="tag tag-success">{t('studioUi.ctr', { percent: r.ctr })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="small st-an-empty">{t('studio.analytics.no_referrers')}</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
