// Expo's default config already supports pnpm workspaces (MOB-04, D6): no watchFolders,
// no node-linker=hoisted. NativeWind wraps it to compile global.css.
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

module.exports = withNativeWind(getDefaultConfig(__dirname), { input: './global.css' });
