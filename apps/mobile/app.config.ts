import type { ConfigContext, ExpoConfig } from 'expo/config';

// MOB-04 (D7–D9): one app, three installable variants, chosen by APP_VARIANT at build time.

export type AppVariant = 'development' | 'staging' | 'production';

interface VariantConfig {
  name: string;
  id: string;
  scheme: string;
}

export const VARIANTS: Record<AppVariant, VariantConfig> = {
  development: { name: 'SofiApp (Dev)', id: 'co.sofiapp.app.dev', scheme: 'sofiapp-dev' },
  staging: { name: 'SofiApp (Staging)', id: 'co.sofiapp.app.staging', scheme: 'sofiapp-staging' },
  production: { name: 'SofiApp', id: 'co.sofiapp.app', scheme: 'sofiapp' },
};

/** No value means a local dev build; anything unknown is a typo that must not reach a store. */
export function resolveVariant(value: string | undefined): AppVariant {
  if (value === undefined || value === '') return 'development';
  if (Object.prototype.hasOwnProperty.call(VARIANTS, value)) return value as AppVariant;
  throw new Error(`Unknown APP_VARIANT "${value}". Use one of: ${Object.keys(VARIANTS).join(', ')}.`);
}

// Brand art: the web's sofiapp-v1.svg rasterized (see CLAUDE.md §2, "Marca"). The splash colors are
// the `background` token of each theme (`src/theme/tokens.generated.ts`), as hex for the native side.
const SPLASH_BACKGROUND = { light: '#faf8ff', dark: '#12141c' };

/** Brand primary, as hex for the Android notification accent (MOB-08). */
export const NOTIFICATION_COLOR = '#2563eb';

/**
 * MOB-23: one text for the two plugins that need the microphone (voice notes and videos from the camera).
 * Never pass `false` to one of them: on Android that removes RECORD_AUDIO from the whole app.
 */
export const MICROPHONE_PERMISSION =
  'SofiApp usa el micrófono para grabar notas de voz y videos y enviarlos a tus contactos.';

/** The Expo project this app is permanently linked to (EAS Build, Update and push tokens). */
export const EXPO_PROJECT_ID = '373e2abf-b836-4ba4-94a7-d89e658c5421';

/** Expo account that owns the project; EAS checks it against the project behind `EXPO_PROJECT_ID`. */
export const EXPO_OWNER = 'sofiapp01s-team';

/**
 * MOB-08: external services, from the build environment (EAS secrets or a local `.env`).
 * - `EAS_PROJECT_ID`: Expo project, required to get an Expo push token. Overrides the linked project
 *   (`EXPO_PROJECT_ID`) when given.
 * - `GOOGLE_SERVICES_JSON`: path of the Firebase file (EAS file secret); local default when absent.
 * - `SENTRY_ORG` / `SENTRY_PROJECT`: source map upload; without them the plugin only warns.
 */
export interface ExternalServices {
  easProjectId: string;
  googleServicesFile: string | undefined;
  sentryOrg: string | undefined;
  sentryProject: string | undefined;
}

export function readExternalServices(env: Record<string, string | undefined>): ExternalServices {
  const blankToUndefined = (value: string | undefined): string | undefined => (value ? value : undefined);
  return {
    easProjectId: blankToUndefined(env.EAS_PROJECT_ID) ?? EXPO_PROJECT_ID,
    googleServicesFile: blankToUndefined(env.GOOGLE_SERVICES_JSON),
    sentryOrg: blankToUndefined(env.SENTRY_ORG),
    sentryProject: blankToUndefined(env.SENTRY_PROJECT),
  };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const appVariant = resolveVariant(process.env.APP_VARIANT);
  const variant = VARIANTS[appVariant];
  const services = readExternalServices(process.env);
  return {
    ...config,
    name: variant.name,
    owner: EXPO_OWNER,
    slug: 'sofiapp',
    scheme: variant.scheme,
    version: '0.1.0',
    orientation: 'portrait',
    // Follows the system theme (D5).
    userInterfaceStyle: 'automatic',
    icon: './assets/images/icon.png',
    ios: { bundleIdentifier: variant.id, supportsTablet: false },
    android: {
      package: variant.id,
      adaptiveIcon: { foregroundImage: './assets/images/adaptive-icon.png', backgroundColor: '#ffffff' },
      // FCM (MOB-08). Never committed: an EAS file secret in the cloud, a local file in dev.
      ...(services.googleServicesFile ? { googleServicesFile: services.googleServicesFile } : {}),
    },
    // expo-secure-store: refresh token in Keychain / Keystore (MOB-05).
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-image',
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 120,
          resizeMode: 'contain',
          backgroundColor: SPLASH_BACKGROUND.light,
          dark: { image: './assets/images/splash-icon.png', backgroundColor: SPLASH_BACKGROUND.dark },
        },
      ],
      // MOB-07: voice notes. Each permission text says why it is asked (store review).
      [
        'expo-audio',
        {
          microphonePermission: MICROPHONE_PERMISSION,
          recordAudioAndroid: true,
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission: 'SofiApp accede a tus fotos y videos para que puedas enviarlos a tus contactos.',
          cameraPermission: 'SofiApp usa la cámara para tomar fotos y enviarlas a tus contactos.',
          microphonePermission: MICROPHONE_PERMISSION,
        },
      ],
      'expo-video',
      // MOB-08: push. Channels are created by the app right before asking (Android 13+ asks then).
      ['expo-notifications', { icon: './assets/images/notification-icon.png', color: NOTIFICATION_COLOR }],
      // MOB-08: crash reports without personal data (see src/observability/).
      [
        '@sentry/react-native/expo',
        { organization: services.sentryOrg, project: services.sentryProject, url: 'https://sentry.io/' },
      ],
    ],
    experiments: { typedRoutes: true },
    // `iosAppStoreId`: App Store id for the update screen; set when the app is published (MOB-09).
    extra: {
      appVariant,
      iosAppStoreId: null,
      eas: { projectId: services.easProjectId },
    },
  };
};
