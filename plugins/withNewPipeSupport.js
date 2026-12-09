const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

/** NewPipeExtractor needs core library desugaring (nio flavour) on Android below 13, and JitPack. */
function withNewPipeSupport(config) {
  config = withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('coreLibraryDesugaringEnabled')) {
      src = src.replace(/android\s*\{/, (m) => `${m}\n    compileOptions {\n        coreLibraryDesugaringEnabled true\n    }\n`);
    }
    if (!src.includes('desugar_jdk_libs_nio')) {
      src = src.replace(/dependencies\s*\{/, (m) => `${m}\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs_nio:2.1.5")\n`);
    }
    cfg.modResults.contents = src;
    return cfg;
  });

  config = withProjectBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('jitpack.io')) {
      src = src.replace(/allprojects\s*\{\s*repositories\s*\{/, (m) => `${m}\n        maven { url 'https://jitpack.io' }`);
    }
    cfg.modResults.contents = src;
    return cfg;
  });

  return config;
}

module.exports = withNewPipeSupport;
