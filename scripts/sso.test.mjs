import { afterEach, expect, jest, spyOn, test } from 'bun:test';
import api from '../src/lib/api.ts';
import { exchangeSsoTicket } from '../src/lib/domains.ts';

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Bun's jest compat has no advanceTimersByTimeAsync; settle pending promises around each tick.
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const advance = async ms => {
  await flush();
  jest.advanceTimersByTime(ms);
  await flush();
};

const throttled = seconds => ({
  isAxiosError: true,
  response: { status: 429, headers: { 'retry-after': String(seconds) } },
});

test('SSO waits past the rounded-down Retry-After before exchanging a throttled ticket', async () => {
  jest.useFakeTimers();
  const post = spyOn(api, 'post')
    .mockRejectedValueOnce(throttled(4))
    .mockResolvedValueOnce({ data: { token: 'signed in' } });
  const pending = exchangeSsoTicket('ticket', new AbortController().signal);
  await advance(4999);
  expect(post).toHaveBeenCalledTimes(1);
  await advance(1);
  expect((await pending).data.token).toBe('signed in');
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
});

test('SSO retries at most once and never resubmits a possibly consumed ticket', async () => {
  jest.useFakeTimers();
  const post = spyOn(api, 'post');
  for (const [error, attempts] of [
    [throttled(0), 2],
    [{ isAxiosError: true, response: { status: 401, headers: {} } }, 1],
    [new Error('lost response'), 1],
  ]) {
    post.mockClear().mockRejectedValue(error);
    const pending = exchangeSsoTicket('ticket', new AbortController().signal).catch(err => err);
    await advance(10000);
    expect(await pending).toBe(error);
    expect(post).toHaveBeenCalledTimes(attempts);
  }
});
