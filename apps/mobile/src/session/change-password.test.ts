import { createApiError } from '@sofiapp/api-client';
import { authApi, handleAccessEvent } from '@/lib/api';
import { registerPushToken } from '@/notifications/push-registration';
import { secureTokenStore } from '@/session/secure-token-store';
import { useSessionStore } from '@/session/session.store';
import { changeOwnPassword } from './change-password';

// MOB-10 D8 / criterion 9: the phone keeps its session with the new tokens.
jest.mock('@/lib/api', () => ({
  authApi: { mobileChangePassword: jest.fn() },
  handleAccessEvent: jest.requireActual('@/lib/api').handleAccessEvent,
}));
jest.mock('@/notifications/push-registration', () => ({ registerPushToken: jest.fn(async () => true) }));
jest.mock('@/session/device-id', () => ({ getDeviceId: jest.fn(async () => '6f9619ff-8b86-4d11-b42d-00c04fc964ff') }));

const change = jest.mocked(authApi.mobileChangePassword);
const TOKENS = { accessToken: 'new-access', refreshToken: 'new-refresh', accessTokenExpiresIn: 900 };

describe('changeOwnPassword', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSessionStore.setState({ status: 'signed-in', rotatingSession: false });
  });

  it('stores the new tokens, registers the push again and stays signed in', async () => {
    const setTokens = jest.spyOn(secureTokenStore, 'setTokens');
    change.mockResolvedValue(TOKENS);

    await changeOwnPassword('actual-123', 'nueva-1234');

    expect(change).toHaveBeenCalledWith({
      actual: 'actual-123',
      nueva: 'nueva-1234',
      deviceId: '6f9619ff-8b86-4d11-b42d-00c04fc964ff',
      platform: expect.stringMatching(/^(ios|android)$/),
    });
    expect(setTokens).toHaveBeenCalledWith(TOKENS);
    expect(registerPushToken).toHaveBeenCalled();
    expect(useSessionStore.getState()).toMatchObject({ status: 'signed-in', rotatingSession: false });
  });

  it('ignores a session-ended event while the tokens are being swapped', async () => {
    let finish: (value: typeof TOKENS) => void = () => undefined;
    change.mockReturnValue(new Promise((resolve) => (finish = resolve)));

    const pending = changeOwnPassword('actual-123', 'nueva-1234');
    await Promise.resolve();
    expect(useSessionStore.getState().rotatingSession).toBe(true);
    handleAccessEvent({ type: 'session-ended', reason: 'revoked' });
    expect(useSessionStore.getState().status).toBe('signed-in');

    finish(TOKENS);
    await pending;
    expect(useSessionStore.getState().rotatingSession).toBe(false);
  });

  it('a wrong current password throws and changes nothing', async () => {
    const setTokens = jest.spyOn(secureTokenStore, 'setTokens');
    change.mockRejectedValue(createApiError(400, { message: 'La contraseña actual no es correcta.' }));

    await expect(changeOwnPassword('mala', 'nueva-1234')).rejects.toMatchObject({ status: 400 });
    expect(setTokens).not.toHaveBeenCalled();
    expect(useSessionStore.getState()).toMatchObject({ status: 'signed-in', rotatingSession: false });
  });
});
