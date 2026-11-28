module.exports = {
  preset: 'jest-expo',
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
