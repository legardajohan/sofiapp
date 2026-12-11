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

export default ({ config }: ConfigContext): ExpoConfig => {
  const appVariant = resolveVariant(process.env.APP_VARIANT);
  const variant = VARIANTS[appVariant];
  return {
    ...config,
    name: variant.name,
    slug: 'sofiapp',
    scheme: variant.scheme,
    version: '0.1.0',
    orientation: 'portrait',
    // Follows the system theme (D5).
    userInterfaceStyle: 'automatic',
    ios: { bundleIdentifier: variant.id, supportsTablet: false },
    android: { package: variant.id },
    // expo-secure-store: refresh token in Keychain / Keystore (MOB-05).
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-image',
      // MOB-06 plays audio only: no microphone permission until recording ships.
      ['expo-audio', { microphonePermission: false, recordAudioAndroid: false }],
      'expo-video',
    ],
    experiments: { typedRoutes: true },
    // `iosAppStoreId`: App Store id for the update screen; set when the app is published (MOB-09).
    extra: { appVariant, iosAppStoreId: null },
  };
};
