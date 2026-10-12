// iOS 27 (the SDK Xcode 27 builds against) traps at launch unless the app adopts the UIScene life cycle.
// Expo SDK 57.0.27 ships EXExpoAppSceneDelegate but its prebuild template does not wire it. This config plugin
// does: it adds the scene manifest to Info.plist, makes the AppDelegate an ExpoReactNativeFactoryProvider and
// drops the window creation that the scene delegate now owns. Remove it when the Expo template does this itself.
const { withDangerousMod, withInfoPlist } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

module.exports = (config) => {
  config = withInfoPlist(config, (c) => {
    c.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{ UISceneConfigurationName: 'Default Configuration', UISceneDelegateClassName: 'EXExpoAppSceneDelegate' }],
      },
    };
    return c;
  });
  return withDangerousMod(config, [
    'ios',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName);
      const file = path.join(dir, 'AppDelegate.swift');
      let src = fs.readFileSync(file, 'utf8');
      if (!src.includes('ExpoReactNativeFactoryProvider')) {
        src = src.replace('class AppDelegate: ExpoAppDelegate {', 'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {');
        src = src.replace(/#if os\(iOS\) \|\| os\(tvOS\)\n {4}window = UIWindow[\s\S]*?#endif\n\n/, '');
        fs.writeFileSync(file, src);
      }
      return c;
    },
  ]);
};
