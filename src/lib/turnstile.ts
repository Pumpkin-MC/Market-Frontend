import type { TurnstileInstance } from '@marsidev/react-turnstile';
import type { RefObject } from 'react';

export async function getTurnstileToken(ref: RefObject<TurnstileInstance | null>) {
  const widget = ref.current;
  if (!widget) return null;

  // Changing language replaces the widget. Never submit its old response or reset its replacement.
  for (const [attempt, timeout] of [2000, 4000].entries()) {
    if (ref.current !== widget) return null;
    try {
      if (attempt > 0) widget.reset();
      const token = await widget.getResponsePromise(timeout);
      if (ref.current === widget && token && !widget.isExpired()) return token;
    } catch {
      // Retry the first timeout once. The form shows its localized error if verification still fails.
    }
  }
  return null;
}
