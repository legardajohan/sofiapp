import { describe, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';
import { queryClient } from './query-client.js';

function http(status: number, data: unknown): AxiosError {
  return new AxiosError('fail', undefined, undefined, undefined, {
    status,
    data,
  } as never);
}

async function run(error: unknown): Promise<number> {
  const queryFn = vi.fn().mockRejectedValue(error);
  const retry = queryClient.getDefaultOptions().queries?.retry as (n: number, e: unknown) => boolean;
  // Drive the retry predicate the way TanStack does: failureCount 0 for the first failure, then 1.
  let calls = 0;
  for (let failureCount = 0; ; failureCount++) {
    await queryFn().catch(() => undefined);
    calls++;
    if (!retry(failureCount, error)) break;
  }
  return calls;
}

describe('queryClient retry', () => {
  it('does not retry a 402 SUBSCRIPTION_REQUIRED', async () => {
    expect(await run(http(402, { code: 'SUBSCRIPTION_REQUIRED' }))).toBe(1);
  });

  it('retries a 500 once', async () => {
    expect(await run(http(500, {}))).toBe(2);
  });
});
