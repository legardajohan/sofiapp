// Expo's default config already supports pnpm workspaces (MOB-04, D6): no watchFolders,
// no node-linker=hoisted. Sentry's variant of it adds the debug ids for source maps (MOB-08).
// NativeWind wraps it to compile global.css.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

module.exports = withNativeWind(getSentryExpoConfig(__dirname), { input: './global.css' });
