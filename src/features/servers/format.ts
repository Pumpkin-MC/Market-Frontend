import type { TFunction } from 'i18next';
import { getLocaleName } from '../../lib/languages';
import { SERVER_TAG_MAP } from './constants';

// Market-Backend's format_player_locale returns English labels for known
// Minecraft locales and the original code for other languages.
const playerLocales = new Map([
  ['English (US)', 'en-US'], ['English (UK)', 'en-GB'], ['English (AU)', 'en-AU'], ['English (CA)', 'en-CA'],
  ['German (DE)', 'de-DE'], ['German (AT)', 'de-AT'], ['German (CH)', 'de-CH'],
  ['French (FR)', 'fr-FR'], ['French (CA)', 'fr-CA'],
  ['Spanish (ES)', 'es-ES'], ['Spanish (MX)', 'es-MX'], ['Spanish (AR)', 'es-AR'],
  ['Portuguese (BR)', 'pt-BR'], ['Portuguese (PT)', 'pt-PT'],
  ['Russian (RU)', 'ru-RU'], ['Ukrainian (UA)', 'uk-UA'], ['Polish (PL)', 'pl-PL'],
  ['Dutch (NL)', 'nl-NL'], ['Italian (IT)', 'it-IT'], ['Turkish (TR)', 'tr-TR'],
  ['Japanese (JP)', 'ja-JP'], ['Korean (KR)', 'ko-KR'],
  ['Chinese Simplified', 'zh-Hans'], ['Chinese Traditional', 'zh-Hant'], ['Chinese (HK)', 'zh-HK'],
  ['Czech (CZ)', 'cs-CZ'], ['Swedish (SE)', 'sv-SE'], ['Norwegian (NO)', 'no-NO'],
  ['Danish (DK)', 'da-DK'], ['Finnish (FI)', 'fi-FI'], ['Hungarian (HU)', 'hu-HU'],
  ['Romanian (RO)', 'ro-RO'], ['Vietnamese (VN)', 'vi-VN'], ['Thai (TH)', 'th-TH'],
  ['Indonesian (ID)', 'id-ID'], ['Arabic', 'ar'], ['Hebrew', 'he'],
]);

export function playerBreakdownLabel(
  group: 'editions' | 'clientBrands' | 'locales' | 'viewDistances',
  label: string,
  names: Intl.DisplayNames,
  t: TFunction,
) {
  if (group === 'locales') {
    const code = playerLocales.get(label) ?? label;
    const name = getLocaleName(names, code);
    if (name) return name;
    return /^[a-z]{2,3}([_-][a-z0-9]+)*$/i.test(code.trim()) ? t('studioUi.unknown') : label;
  }
  if (group === 'editions' && label === 'Bedrock') return t('serversUi.bedrock');
  if (group === 'clientBrands' && label === 'Vanilla') return t('serversUi.tag_vanilla');
  if (group === 'viewDistances') {
    const chunks = /^(\d+) chunks$/.exec(label);
    if (chunks) return t('serversUi.chunks', { count: Number(chunks[1]) });
  }
  return label;
}

export function pluginLanguageLabel(label: string, t: TFunction) {
  if (label === 'Rust (Native)') return t('serversUi.nativeRust');
  if (label === 'Wasm (Unknown)') return t('serversUi.unknownWasm');
  return label;
}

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
