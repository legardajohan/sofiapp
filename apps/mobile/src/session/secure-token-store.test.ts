import * as SecureStore from 'expo-secure-store';
import { REFRESH_TOKEN_KEY, secureTokenStore } from './secure-token-store';

// MOB-05 criterion 1: refresh in the secure store, access token only in memory.
describe('secureTokenStore', () => {
  it('keeps the access token in memory and only the refresh token in the secure store', async () => {
    await secureTokenStore.setTokens({ accessToken: 'access-1', refreshToken: 'refresh-1', accessTokenExpiresIn: 900 });

    expect(secureTokenStore.getAccessToken()).toBe('access-1');
    expect(await secureTokenStore.getRefreshToken()).toBe('refresh-1');
    const written = jest.mocked(SecureStore.setItemAsync).mock.calls.map(([key, value]) => [key, value]);
    expect(written).toEqual([[REFRESH_TOKEN_KEY, 'refresh-1']]);
    expect(written.flat()).not.toContain('access-1');
  });

  it('clear forgets both', async () => {
    await secureTokenStore.setTokens({ accessToken: 'a', refreshToken: 'r', accessTokenExpiresIn: 900 });
    await secureTokenStore.clear();
    expect(secureTokenStore.getAccessToken()).toBeNull();
    expect(await secureTokenStore.getRefreshToken()).toBeNull();
  });
});
