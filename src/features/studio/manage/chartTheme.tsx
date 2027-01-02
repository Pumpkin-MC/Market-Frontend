import React from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid } from 'recharts';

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
      formatDate(label: string | undefined) {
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
