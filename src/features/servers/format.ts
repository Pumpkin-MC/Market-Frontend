import type { TFunction } from 'i18next';
import { SERVER_TAG_MAP } from './constants';

export function serverTagLabel(tag: string, t: TFunction) {
  if (tag === 'crossplay') return t('serversUi.crossplay');
  const key = SERVER_TAG_MAP[tag]?.labelKey;
  return key ? t(key) : tag;
}

export function relativeServerTime(iso: string | null, t: TFunction) {
  if (!iso) return t('serversUi.never');
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return t('serversUi.justNow');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('serversUi.minutesAgo', { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('serversUi.hoursAgo', { hours });
  return t('serversUi.daysAgo', { days: Math.floor(hours / 24) });
}
