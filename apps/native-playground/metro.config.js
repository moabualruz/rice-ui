const { getDefaultConfig } = require('expo/metro-config');

// Expo SDK 52+ configures npm-workspace monorepos automatically (watchFolders and nodeModulesPaths for
// the workspace root), so the packages/native and packages/tokens sources resolve without extra settings.
module.exports = getDefaultConfig(__dirname);
