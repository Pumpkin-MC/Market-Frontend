import type { ParseKeys, TFunction } from 'i18next';

export interface FormError {
  key: Extract<ParseKeys, `accountUi.${string}` | 'common.error'>;
  detail?: unknown;
}

// Resolve client-side errors on render so changing language updates existing notices.
export function formErrorText(error: FormError, t: TFunction) {
  return typeof error.detail === 'string' && error.detail.trim() ? error.detail : t(error.key);
}
