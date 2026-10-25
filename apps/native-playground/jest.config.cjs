module.exports = {
  preset: 'jest-expo',
  watchman: false,
  // jest-expo transforms React Native packages; TanStack Table ships ESM only, so it is transformed too.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@tanstack/.*|eventsource-parser))',
  ],
  testMatch: ['<rootDir>/catalog/**/*.test.{ts,tsx}', '<rootDir>/*.test.{ts,tsx}'],
};
