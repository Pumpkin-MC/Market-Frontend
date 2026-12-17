import { expect, test } from 'bun:test';
import { getTurnstileToken } from '../src/lib/turnstile.ts';

test('changing language discards pending Turnstile responses and leaves the new widget alone', async () => {
  const resets = [];
  const ref = { current: {
    getResponsePromise: async () => 'old response',
    isExpired: () => false,
    reset: () => resets.push('old'),
  } };
  const pending = getTurnstileToken(ref);
  ref.current = {
    getResponsePromise: async () => 'new response',
    isExpired: () => false,
    reset: () => resets.push('new'),
  };
  expect(await pending).toBeNull();
  expect(await getTurnstileToken(ref)).toBe('new response');
  expect(resets).toEqual([]);
});

test('expired challenges and timeouts trigger one reset and a bounded retry', async () => {
  for (const expired of [true, false]) {
    const calls = [];
    const ref = { current: {
      async getResponsePromise(timeout) {
        calls.push(timeout);
        if (!expired) throw new Error('timeout');
        return timeout === 2000 ? 'expired' : 'fresh';
      },
      isExpired: () => calls.length === 1,
      reset: () => calls.push('reset'),
    } };
    expect(await getTurnstileToken(ref)).toBe(expired ? 'fresh' : null);
    expect(calls).toEqual([2000, 'reset', 4000]);
  }
});
