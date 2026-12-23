const { withAndroidManifest } = require('expo/config-plugins');

/**
 * expo-media-library's config plugin declares READ_EXTERNAL_STORAGE and WRITE_EXTERNAL_STORAGE
 * without android:maxSdkVersion. Android 13+ reads media through READ_MEDIA_VIDEO instead, so cap
 * both at API 32, as the library's own manifest and the Android docs do.
 *
 * In SDK 58 the prebuild manifest template already declares both with maxSdkVersion="32"
 * (@expo/config-plugins build/plugins/withAndroidBaseMods.js), and Expo's permission mod only adds
 * names that are missing, so the plugin's uncapped entries are dropped today. This plugin is the
 * guard that keeps the cap if the template or mod order changes: it caps an existing entry and
 * adds a capped entry when one is missing, so it works whether it runs before or after them.
 */
const MAX_SDK = '32';
const CAPPED_PERMISSIONS = [
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

function capLegacyStoragePermissions(manifest) {
  const root = manifest.manifest;
  if (!Array.isArray(root['uses-permission'])) root['uses-permission'] = [];
  const entries = root['uses-permission'];

  for (const name of CAPPED_PERMISSIONS) {
    const matches = entries.filter((entry) => entry.$ && entry.$['android:name'] === name);
    if (matches.length === 0) {
      entries.push({ $: { 'android:name': name, 'android:maxSdkVersion': MAX_SDK } });
      continue;
    }
    for (const entry of matches) {
      entry.$['android:maxSdkVersion'] = MAX_SDK;
    }
  }
  return manifest;
}

function withLegacyStorageMaxSdk(config) {
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = capLegacyStoragePermissions(cfg.modResults);
    return cfg;
  });
}

module.exports = withLegacyStorageMaxSdk;
module.exports.capLegacyStoragePermissions = capLegacyStoragePermissions;
