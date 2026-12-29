import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../utils/logger.js';
import { metaConnectionClient } from './meta-connection.client.js';

function response(status: number, body: unknown): Response {
  return { ok: status < 400, status, json: () => Promise.resolve(body) } as Response;
}

describe('metaConnectionClient', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    [200, { id: 'phone-1' }, 'ok'],
    [401, { error: { code: 190, error_subcode: 463 } }, 'token_invalid'],
    [403, { error: { code: 200 } }, 'access_lost'],
    [400, { error: { code: 100, error_subcode: 33 } }, 'access_lost'],
    [400, { error: { code: 100 } }, 'unknown'],
    [429, { error: { code: 190 } }, 'unknown'],
    [503, {}, 'unknown'],
  ])('probe: HTTP %i %j → %s', async (status, body, expected) => {
    fetchMock.mockResolvedValue(response(status, body));
    expect(await metaConnectionClient.probe('phone-1', 'tok')).toBe(expected);
  });

  it('probe: a network failure is unknown, never a broken connection', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    expect(await metaConnectionClient.probe('phone-1', 'tok')).toBe('unknown');
  });

  it('inspectToken: returns the date Meta reports', async () => {
    fetchMock.mockResolvedValue(response(200, { data: { is_valid: true, expires_at: 1800000000 } }));
    expect(await metaConnectionClient.inspectToken('tok')).toEqual({
      expiresAt: new Date(1800000000 * 1000),
    });
  });

  it.each([{ is_valid: true, expires_at: 0 }, { is_valid: true }])(
    'inspectToken: %j has no known date',
    async (data) => {
      fetchMock.mockResolvedValue(response(200, { data }));
      expect(await metaConnectionClient.inspectToken('tok')).toEqual({ expiresAt: null });
    },
  );

  it('inspectToken: never logs the token, even when the request fails', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(new Error('failed https://graph?input_token=secret-token'));
    expect(await metaConnectionClient.inspectToken('secret-token')).toBeNull();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-token');
  });
});
