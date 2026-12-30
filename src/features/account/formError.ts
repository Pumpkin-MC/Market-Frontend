import type { ParseKeys, TFunction } from 'i18next';

export interface FormError {
  key: Extract<ParseKeys, `accountUi.${string}` | 'common.error'>;
  detail?: unknown;
}

// The API sends English messages without error codes. Only use them to
// distinguish cases that need more specific guidance than the form's default.
const serverErrors = new Map<string, FormError['key']>([
  ['Security check failed', 'accountUi.captcha_required'],
  ['Username or email already exists', 'accountUi.registration_taken'],
  ['Username or email already taken. Please try registering again with a different one.', 'accountUi.registration_taken'],
  ['Invalid or expired 2FA token', 'accountUi.reload_login'],
  ['Invalid or expired 2FA session token', 'accountUi.reload_login'],
  ['Passkey login session expired or not found', 'accountUi.reload_login'],
  ['Invalid or expired reset token', 'accountUi.reset_expired'],
  ['This reset link is no longer valid because the password has already been changed.', 'accountUi.reset_invalid'],
  ['Password must be at least 8 characters long', 'accountUi.password_length'],
  ['Password must contain at least one uppercase letter', 'accountUi.uppercase'],
  ['Password must contain at least one lowercase letter', 'accountUi.lowercase'],
  ['Password must contain at least one number', 'accountUi.number'],
  ['Password must contain at least one special character', 'accountUi.special'],
]);

export function formErrorText(error: FormError, t: TFunction) {
  const key = typeof error.detail === 'string' ? serverErrors.get(error.detail) : undefined;
  return t(key ?? error.key);
}
