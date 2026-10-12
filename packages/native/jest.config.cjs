module.exports = {
  preset: 'jest-expo',
  // jest-expo transforms React Native packages; TanStack Table ships ESM only, so it is transformed too.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@tanstack/.*))',
  ],
  testTimeout: 30000,
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.test.{ts,tsx}', '!src/index.ts'],
  coverageReporters: ['text'],
  coverageThreshold: { global: { statements: 85 } },
};
