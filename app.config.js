/**
 * Extends app.json. CI sets CHRONO_BUILD_NUMBER to the workflow run number, so every published
 * APK has its own versionCode and versionName, matching its release tag. Local builds keep app.json.
 */
module.exports = ({ config }) => {
  const raw = process.env.CHRONO_BUILD_NUMBER;
  if (!raw) return config;
  const build = Number(raw);
  if (!Number.isInteger(build) || build < 1) {
    throw new Error(`CHRONO_BUILD_NUMBER must be a positive integer, got "${raw}"`);
  }
  const [major, minor] = config.version.split('.');
  return {
    ...config,
    version: `${major}.${minor}.${build}`,
    android: { ...config.android, versionCode: build },
  };
};
