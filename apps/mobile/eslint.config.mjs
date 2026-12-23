// MOB-04 (D13): shared base rules + Expo's React Native config (it brings React and React Hooks).
import base from '@sofiapp/eslint-config/base';
import expo from 'eslint-config-expo/flat.js';

export default [
  { ignores: ['node_modules/', '.expo/', 'dist/', 'android/', 'ios/', 'expo-env.d.ts'] },
  ...expo,
  ...base,
  {
    files: ['*.config.js', 'babel.config.js', 'metro.config.js', 'tailwind.config.js', 'jest.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
];
