const preset = require('jest-expo/jest-preset');

const SCRIPT = '\\.[jt]sx?$';

module.exports = {
  preset: 'jest-expo',
  watchman: false,
  // The editors catalog cases read the synthetic models of the editors tests, which are .mjs; the script transform takes them.
  transform: Object.fromEntries(Object.entries(preset.transform).map(([pattern, value]) => [pattern === SCRIPT ? '\\.m?[jt]sx?$' : pattern, value])),
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'mjs', 'json'],
  // jest-expo transforms React Native packages; TanStack Table, the rice-flow model and the editors ship ESM only and @rn-primitives ships JSX in its dist, so they are transformed too.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@tanstack/.*|@rn-primitives/.*|@moabualruz/.*|eventsource-parser))',
  ],
  testMatch: ['<rootDir>/catalog/**/*.test.{ts,tsx}', '<rootDir>/*.test.{ts,tsx}'],
};
