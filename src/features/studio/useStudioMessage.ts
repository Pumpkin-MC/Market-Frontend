import { useCallback, useState } from 'react';
import { isAxiosError } from 'axios';
import type { ParseKeys, TFunction } from 'i18next';
import type { ValidationError } from '../../lib/fileValidation';

type Message = ParseKeys | ValidationError;

export function useStudioMessage(t: TFunction) {
    const [message, setMessage] = useState<Message | null>(null);
    // Validation callbacks are values, not React state updaters.
    const set = useCallback((next: Message | null) => setMessage(() => next), []);
    const text = typeof message === 'function' ? message(t) : message && t(message);
    return [text, set] as const;
}

export function developerNameError(reason?: string) {
    if (reason === 'Developer name must be at least 2 characters') return 'accountUi.dev_name_short';
    if (reason === 'Developer name must be at most 60 characters') return 'studioUi.name_too_long';
    return 'developer.onboarding.name_taken_error';
}

// The API returns both plain text and JSON errors without a stable error code.
export function studioError(error: unknown, fallback: ParseKeys): ParseKeys {
    const data = isAxiosError(error) ? error.response?.data : null;
    const message = typeof data === 'string' ? data : data?.error ?? data?.message;
    if (typeof message !== 'string') return fallback;
    if (message.startsWith('Invalid 2FA verification code.')) return 'accountUi.invalid_otp';
    if (message.startsWith('A 6-digit 2FA code is required')) return 'studioUi.enter_2fa';
    if (message.startsWith('Two-Factor Authentication (2FA) or a Passkey')) return 'studio.readiness.check_security_missing';
    if (message.startsWith('Two-Factor Authentication (2FA)')) return 'studio.listing.tfa_required';
    if (message.startsWith('This developer name is already taken.')) return 'developer.onboarding.name_taken_error';
    if (message === 'Plugin name is required.') return 'studio.readiness.check_name_missing';
    if (message === 'Plugin name cannot exceed 64 characters.') return 'studioUi.plugin_name_too_long';
    if (message === 'Recipient username or email is required.') return 'studioUi.enter_recipient';
    if (message.startsWith('You must set up a developer profile before')) return 'studio.settings.no_profile_title';
    if (message.startsWith('You must complete Developer Onboarding')) return 'studio.settings.complete_onboarding_btn';
    if (message.startsWith('You must connect your payout account')) return 'studio.pricing.connect_payout_hint';
    if (message.startsWith('Cannot publish plugin. Please resolve')) return 'developer.dashboard.publish_missing_banner';
    return fallback;
}
