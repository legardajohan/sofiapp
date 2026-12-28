import type { ConfigContext } from 'expo/config';
import buildConfig, {
  EXPO_OWNER,
  EXPO_PROJECT_ID,
  PRIVACY_ACCESSED_API_TYPES,
  readExternalServices,
  resolveVariant,
  VARIANTS,
} from './app.config';

function configFor(variant: string | undefined): ReturnType<typeof buildConfig> {
  const previous = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    return buildConfig({ config: {} } as ConfigContext);
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
}

describe('app.config', () => {
  it.each([
    ['development', 'SofiApp (Dev)', 'co.sofiapp.app.dev', 'sofiapp-dev'],
    ['staging', 'SofiApp (Staging)', 'co.sofiapp.app.staging', 'sofiapp-staging'],
    ['production', 'SofiApp', 'co.sofiapp.app', 'sofiapp'],
  ])('builds the %s variant with its own name, identifiers and scheme', (variant, name, id, scheme) => {
    const config = configFor(variant);
    expect(config.name).toBe(name);
    expect(config.ios?.bundleIdentifier).toBe(id);
    expect(config.android?.package).toBe(id);
    expect(config.scheme).toBe(scheme);
    expect(config.extra?.appVariant).toBe(variant);
  });

  it('gives every variant a different identifier', () => {
    const ids = Object.values(VARIANTS).map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('falls back to development without a value', () => {
    expect(resolveVariant(undefined)).toBe('development');
    expect(resolveVariant('')).toBe('development');
    expect(configFor(undefined).ios?.bundleIdentifier).toBe('co.sofiapp.app.dev');
  });

  it('ships the brand icon, adaptive icon and splash in every variant', () => {
    for (const variant of Object.keys(VARIANTS)) {
      const config = configFor(variant);
      expect(config.icon).toBe('./assets/images/icon.png');
      expect(config.android?.adaptiveIcon?.foregroundImage).toBe('./assets/images/adaptive-icon.png');
      const splash = config.plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
      expect(splash).toBeDefined();
    }
  });

  it('asks for microphone, camera and photos with a reason in Spanish (MOB-07)', () => {
    const plugins = configFor('production').plugins ?? [];
    const options = (name: string): Record<string, unknown> => {
      const entry = plugins.find((p) => Array.isArray(p) && p[0] === name);
      return (Array.isArray(entry) ? entry[1] : {}) as Record<string, unknown>;
    };
    expect(options('expo-audio')).toMatchObject({ recordAudioAndroid: true, microphonePermission: expect.stringMatching(/notas de voz/) });
    expect(options('expo-image-picker')).toMatchObject({
      cameraPermission: expect.stringMatching(/cámara/),
      photosPermission: expect.stringMatching(/fotos/),
    });
  });

  it('declares no background audio and no Face ID text, since the app uses neither (MOB-22)', () => {
    const plugins = configFor('production').plugins ?? [];
    const options = (name: string): Record<string, unknown> => {
      const entry = plugins.find((p) => Array.isArray(p) && p[0] === name);
      return (Array.isArray(entry) ? entry[1] : {}) as Record<string, unknown>;
    };
    expect(options('expo-audio')).toMatchObject({ enableBackgroundPlayback: false });
    expect(options('expo-audio').enableBackgroundRecording).not.toBe(true);
    expect(options('expo-secure-store')).toEqual({ faceIDPermission: false });
  });

  it('wires push and Sentry, with the brand notification icon (MOB-08)', () => {
    const plugins = configFor('production').plugins ?? [];
    const names = plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    expect(names).toEqual(expect.arrayContaining(['expo-notifications', '@sentry/react-native/expo']));
    const push = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications') as [string, Record<string, unknown>];
    expect(push[1]).toMatchObject({ icon: './assets/images/notification-icon.png', color: '#2563eb' });
  });

  it('reads the external services from the environment and ignores blanks (MOB-08)', () => {
    expect(readExternalServices({})).toEqual({
      easProjectId: EXPO_PROJECT_ID,
      googleServicesFile: undefined,
      sentryOrg: undefined,
      sentryProject: undefined,
    });
    expect(
      readExternalServices({ EAS_PROJECT_ID: 'abc', GOOGLE_SERVICES_JSON: '/tmp/g.json', SENTRY_ORG: '', SENTRY_PROJECT: 'm' }),
    ).toEqual({ easProjectId: 'abc', googleServicesFile: '/tmp/g.json', sentryOrg: undefined, sentryProject: 'm' });
  });

  it('links every variant to the existing Expo project and owner by default', () => {
    const previous = process.env.EAS_PROJECT_ID;
    delete process.env.EAS_PROJECT_ID;
    try {
      for (const variant of Object.keys(VARIANTS)) {
        const config = configFor(variant);
        expect(config.owner).toBe('sofiapp01s-team');
        expect(config.slug).toBe('sofiapp');
        expect(config.extra?.eas).toEqual({ projectId: '373e2abf-b836-4ba4-94a7-d89e658c5421' });
      }
      expect(readExternalServices({ EAS_PROJECT_ID: '' }).easProjectId).toBe(EXPO_PROJECT_ID);
      expect(EXPO_OWNER).toBe('sofiapp01s-team');
    } finally {
      if (previous !== undefined) process.env.EAS_PROJECT_ID = previous;
    }
  });

  it('lets EAS_PROJECT_ID override the project and only adds the Firebase file when given (MOB-08)', () => {
    const previous = { ...process.env };
    process.env.EAS_PROJECT_ID = 'project-1';
    process.env.GOOGLE_SERVICES_JSON = './google-services.json';
    try {
      const config = buildConfig({ config: {} } as ConfigContext);
      expect(config.extra?.eas).toEqual({ projectId: 'project-1' });
      expect(config.android?.googleServicesFile).toBe('./google-services.json');
    } finally {
      process.env = previous;
    }
    expect(configFor('development').android?.googleServicesFile).toBeUndefined();
  });

  it('declares exempt encryption and the privacy manifest reasons in every variant (MOB-22)', () => {
    for (const variant of Object.keys(VARIANTS)) {
      const ios = configFor(variant).ios;
      expect(ios?.config?.usesNonExemptEncryption).toBe(false);
      expect(ios?.privacyManifests?.NSPrivacyAccessedAPITypes).toBe(PRIVACY_ACCESSED_API_TYPES);
    }
    const reasons = Object.fromEntries(
      PRIVACY_ACCESSED_API_TYPES.map((api) => [api.NSPrivacyAccessedAPIType, api.NSPrivacyAccessedAPITypeReasons]),
    );
    // What React Native 0.88 itself declares must never be dropped.
    expect(reasons.NSPrivacyAccessedAPICategoryUserDefaults).toContain('CA92.1');
    expect(reasons.NSPrivacyAccessedAPICategoryFileTimestamp).toContain('C617.1');
    expect(reasons.NSPrivacyAccessedAPICategorySystemBootTime).toContain('35F9.1');
  });

  it('keeps the production bundle identifier for the App Store (MOB-22)', () => {
    expect(configFor('production').ios?.bundleIdentifier).toBe('co.sofiapp.app');
    expect(configFor('production').ios?.supportsTablet).toBe(false);
  });

  it('throws on an unknown variant', () => {
    expect(() => resolveVariant('prod')).toThrow(/Unknown APP_VARIANT "prod"/);
    expect(() => resolveVariant('toString')).toThrow(/Unknown APP_VARIANT/);
  });
});
