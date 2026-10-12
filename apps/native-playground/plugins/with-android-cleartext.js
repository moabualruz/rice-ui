// The Live proof screen (LiveScreen.tsx) streams from a stub on the development host over plain HTTP
// (10.0.2.2 from the Android emulator). Release builds of Android 9+ refuse cleartext traffic by default, so this
// playground turns it on. It is a playground; a product app would pin a network security config instead.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$['android:usesCleartextTraffic'] = 'true';
    return c;
  });
