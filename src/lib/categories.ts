import i18n from './i18n';

// Category names are also used as filter values and persisted by the API.
const categoryKeys = {
  'Admin Tools': 'storeUi.category_admin',
  'Economy': 'storeUi.category_economy',
  'Fun': 'storeUi.category_fun',
  'World Management': 'storeUi.category_world',
  'Utilities': 'storeUi.category_utilities',
  'Chat': 'storeUi.category_chat',
  'Other': 'storeUi.category_other',
} as const;

export function categoryLabel(name?: string | null): string {
  if (!name || !Object.hasOwn(categoryKeys, name)) return name ?? '';
  return i18n.t(categoryKeys[name as keyof typeof categoryKeys]);
}

export function categoryOptions() {
  return Object.keys(categoryKeys).map(value => ({ value, label: categoryLabel(value) }));
}
