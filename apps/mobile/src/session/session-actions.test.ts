import { createApiError } from '@sofiapp/api-client';
import { AI_DISCLOSURE_VERSION, type IAppConfig } from '@sofiapp/shared/account';
import type { ISessionProfile } from '@sofiapp/shared/auth';
import { accountApi, appConfigApi, authApi } from '@/lib/api';
import { secureTokenStore } from '@/session/secure-token-store';
import { useSessionStore } from '@/session/session.store';
import * as Notifications from 'expo-notifications';
import { usePendingIntent } from '@/notifications/pending-intent.store';
import { acceptAiDisclosure, bootstrap, signIn, signOut } from './session-actions';

// MOB-05: restore (criterion 2), superadmin (3), access (4), consent (6), minimum version (10),
// logout (11).
jest.mock('@/lib/api', () => ({
  authApi: { me: jest.fn(), mobileLogin: jest.fn(), mobileLogout: jest.fn() },
  accountApi: { getAiConsent: jest.fn(), acceptAiConsent: jest.fn() },
  appConfigApi: { get: jest.fn() },
}));

const me = jest.mocked(authApi.me);
const getConsent = jest.mocked(accountApi.getAiConsent);
const getConfig = jest.mocked(appConfigApi.get);

const PROFILE: ISessionProfile = {
  sub: 'u1',
  nombre: 'Ana Pérez',
  email: 'ana@empresa.co',
  rol: 'admin',
  rolEmpresa: 'asesor',
  tenantId: 't1',
  esPrincipal: false,
  puedeGestionarAdministradores: false,
  subscriptionRequired: false,
};

const CONFIG: IAppConfig = {
  minAppVersion: { ios: '0.0.0', android: '0.0.0' },
  supportEmail: null,
  privacyPolicyUrl: 'https://sofiapp.co/privacidad',
  accountDeletionUrl: null,
};

const ACCEPTED = { currentVersion: AI_DISCLOSURE_VERSION, acceptedVersion: AI_DISCLOSURE_VERSION, acceptedAt: '2026-12-10T00:00:00Z' };

async function storedSession(): Promise<void> {
  await secureTokenStore.setTokens({ accessToken: 'a', refreshToken: 'r', accessTokenExpiresIn: 900 });
}

beforeEach(async () => {
  jest.clearAllMocks();
  await secureTokenStore.clear();
  useSessionStore.setState({ status: 'booting', user: null, config: null });
  getConfig.mockResolvedValue(CONFIG);
  me.mockResolvedValue(PROFILE);
  getConsent.mockResolvedValue(ACCEPTED);
});

const status = (): string => useSessionStore.getState().status;

describe('bootstrap', () => {
  it('without a stored refresh token goes to the login', async () => {
    await bootstrap();
    expect(status()).toBe('signed-out');
    expect(me).not.toHaveBeenCalled();
  });

  it('restores the session without credentials', async () => {
    await storedSession();
    await bootstrap();
    expect(status()).toBe('signed-in');
    expect(useSessionStore.getState().user?.nombre).toBe('Ana Pérez');
  });

  it('asks for the AI disclosure when the accepted version is not the current one', async () => {
    await storedSession();
    getConsent.mockResolvedValue({ currentVersion: AI_DISCLOSURE_VERSION, acceptedVersion: null, acceptedAt: null });
    await bootstrap();
    expect(status()).toBe('needs-ai-consent');
  });

  it('a company that is not enabled shows the access screen', async () => {
    await storedSession();
    me.mockResolvedValue({ ...PROFILE, subscriptionRequired: true });
    await bootstrap();
    expect(status()).toBe('access-unavailable');
    expect(getConsent).not.toHaveBeenCalled();
  });

  it('without network keeps the session and offers a retry', async () => {
    await storedSession();
    me.mockRejectedValue(createApiError(0, undefined, 'sin red'));
    await bootstrap();
    expect(status()).toBe('offline');
    expect(await secureTokenStore.getRefreshToken()).toBe('r');
  });

  it('an older installed version than the minimum asks to update', async () => {
    await storedSession();
    getConfig.mockResolvedValue({ ...CONFIG, minAppVersion: { ios: '2.0.0', android: '2.0.0' } });
    await bootstrap();
    expect(status()).toBe('update-required');
    expect(me).not.toHaveBeenCalled();
  });

  it('a failing config does not stop the app', async () => {
    await storedSession();
    getConfig.mockRejectedValue(createApiError(0, undefined));
    await bootstrap();
    expect(status()).toBe('signed-in');
  });

  it('a superadmin token ends the session', async () => {
    await storedSession();
    me.mockResolvedValue({ ...PROFILE, rol: 'superadmin', tenantId: null });
    await bootstrap();
    expect(status()).toBe('signed-out');
    expect(await secureTokenStore.getRefreshToken()).toBeNull();
  });
});

describe('signIn', () => {
  it('stores the tokens and resolves the session', async () => {
    jest.mocked(authApi.mobileLogin).mockResolvedValue({
      accessToken: 'a1',
      refreshToken: 'r1',
      accessTokenExpiresIn: 900,
      user: PROFILE,
    });
    await signIn('ana@empresa.co', 'secret');
    expect(authApi.mobileLogin).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ana@empresa.co', password: 'secret', deviceId: expect.any(String) }),
    );
    expect(secureTokenStore.getAccessToken()).toBe('a1');
    expect(await secureTokenStore.getRefreshToken()).toBe('r1');
    expect(status()).toBe('signed-in');
  });
});

describe('signOut (criterion 11)', () => {
  it('calls the mobile logout with the refresh token and forgets everything local', async () => {
    await storedSession();
    useSessionStore.setState({ status: 'signed-in', user: PROFILE });
    await signOut();
    expect(authApi.mobileLogout).toHaveBeenCalledWith('r');
    expect(await secureTokenStore.getRefreshToken()).toBeNull();
    expect(status()).toBe('signed-out');
    expect(useSessionStore.getState().user).toBeNull();
  });

  it('leaves no badge, shown notification or waiting push of that user (MOB-08 criterion 7)', async () => {
    await storedSession();
    usePendingIntent.getState().set({ kind: 'conversation', conversationId: '64b7f0c2a1b2c3d4e5f60718' });
    await signOut();
    expect(Notifications.setBadgeCountAsync).toHaveBeenCalledWith(0);
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    expect(usePendingIntent.getState().target).toBeNull();
  });

  it('without network still ends the session on the phone', async () => {
    await storedSession();
    jest.mocked(authApi.mobileLogout).mockRejectedValue(createApiError(0, undefined));
    await signOut();
    expect(await secureTokenStore.getRefreshToken()).toBeNull();
    expect(status()).toBe('signed-out');
  });
});

describe('acceptAiDisclosure', () => {
  it('sends the current text version and opens the inbox', async () => {
    useSessionStore.setState({ status: 'needs-ai-consent' });
    await acceptAiDisclosure();
    expect(accountApi.acceptAiConsent).toHaveBeenCalledWith({
      textVersion: AI_DISCLOSURE_VERSION,
      platform: expect.stringMatching(/^(ios|android)$/),
      appVersion: '1.0.0',
    });
    expect(status()).toBe('signed-in');
  });
});
