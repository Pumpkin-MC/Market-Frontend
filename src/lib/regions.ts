import { getCodeList } from 'country-list';

type Region = { country?: string | null; countryName?: string | null };

const displayNames = new Map<string, Intl.DisplayNames>();

function getRegionNames(language: string) {
  let names = displayNames.get(language);
  if (!names) {
    names = new Intl.DisplayNames(language, { type: 'region', fallback: 'none' });
    displayNames.set(language, names);
  }
  return names;
}

export function regionName({ country, countryName }: Region, language: string) {
  if (!country || !/^[a-z]{2}$/i.test(country)) return countryName || country || '';
  const names = getRegionNames(language);
  return names.of(country.toUpperCase()) || countryName || country;
}

export function getCountryOptions(language: string) {
  const names = getRegionNames(language);
  const collator = new Intl.Collator(language);
  return Object.entries(getCodeList())
    .map(([code, name]) => ({ value: code, label: names.of(code.toUpperCase()) || name }))
    .sort((a, b) => collator.compare(a.label, b.label));
}
