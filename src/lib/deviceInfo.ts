import i18n from './i18n';
import type { TFunction } from 'i18next';

// Translate generic names supplied by the sessions API, preserving product names and versions.
export function sessionLabel(value: string, t: TFunction): string {
  switch (value) {
    case 'Unknown Device': return t('accountUi.unknown_device');
    case 'Web Device': return t('accountUi.web_device');
    case 'Unknown OS': return t('accountUi.unknown_os');
    case 'Web Browser': return t('accountUi.browser');
    case 'Android Phone': return t('accountUi.android_phone');
    case 'Unknown IP': return t('accountUi.unknown_ip');
    default: return value.replace(/^(OnePlus|Xiaomi) Device \((.+)\)$/, '$1 ($2)');
  }
}

/**
 * Returns a human-friendly default name for a passkey based on the current platform and browser.
 * e.g. "Mac (Chrome)", "iPhone (Safari)", "Windows (Edge)", "Android (Chrome)"
 */
export function getDevicePasskeyName(): string {
  if (typeof window === 'undefined' || !navigator?.userAgent) {
    return i18n.t('accountUi.passkey');
  }

  const ua = navigator.userAgent;

  let os = i18n.t('accountUi.device');
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Windows NT 10.0|Windows NT 11.0/i.test(ua)) os = 'Windows';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Opera|OPR\//i.test(ua)) browser = 'Opera';

  if (os && browser) {
    return `${os} (${browser})`;
  }
  return os || browser || i18n.t('accountUi.passkey');
}
