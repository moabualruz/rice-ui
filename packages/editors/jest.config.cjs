const preset = require('jest-expo/jest-preset');

const SCRIPT = '\\.[jt]sx?$';

module.exports = {
  preset: 'jest-expo',
  // The shared synthetic fixtures are .mjs (the headless vitest tests read them too); the script transform takes them.
  transform: Object.fromEntries(Object.entries(preset.transform).map(([pattern, value]) => [pattern === SCRIPT ? '\\.m?[jt]sx?$' : pattern, value])),
  moduleNameMapper: {
    // Sources import siblings with the .js extension TypeScript resolves to .ts; jest resolves the source the same way.
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // The rice-flow model exports an `import` condition only, which jest's require resolver does not take.
    '^@moabualruz/rice-flow-model$': '<rootDir>/../../node_modules/@moabualruz/rice-flow-model/dist/index.js',
  },
  watchman: false,
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'mjs', 'json'],
  // jest-expo transforms React Native packages; TanStack Table, eventsource-parser and the rice-flow model ship ESM only.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@tanstack/.*|@moabualruz/.*|eventsource-parser))',
  ],
  testTimeout: 30000,
  testMatch: ['<rootDir>/src/native/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/native/**/*.{ts,tsx}', '!src/native/**/*.test.{ts,tsx}', '!src/native/index.ts'],
  coverageReporters: ['text'],
  coverageThreshold: { global: { statements: 85 } },
};
