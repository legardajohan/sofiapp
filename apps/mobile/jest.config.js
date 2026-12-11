// MOB-04: jest-expo + React Native Testing Library. pnpm keeps packages under node_modules/.pnpm,
// so the transform allow-list matches both layouts.
module.exports = {
  preset: 'jest-expo',
  // The first render transforms React Native, NativeWind and the router on demand: cold runs (CI)
  // need more than Jest's 5 s default.
  testTimeout: 20000,
  setupFiles: ['<rootDir>/jest.setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.after-env.js'],
  testPathIgnorePatterns: ['/node_modules/', '/.expo/'],
  transformIgnorePatterns: [
    'node_modules/(?!(\\.pnpm|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router|nativewind|react-native-css-interop|@rn-primitives/.*|@tanstack/.*|zustand|standard-navigation))',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Its `exports` hands Jest an `.mjs` build, which babel-jest does not transform: use the CJS one.
    '^lucide-react-native$': require.resolve('lucide-react-native'),
  },
};
