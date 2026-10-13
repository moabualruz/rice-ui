const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.projectRoot = __dirname;
config.watchFolders = [];
config.resolver.disableHierarchicalLookup = true;
config.resolver.enableGlobalPackages = false;
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
config.resolver.extraNodeModules = {};
module.exports = config;
