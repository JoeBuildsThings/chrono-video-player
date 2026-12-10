const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withProjectBuildGradle, withDangerousMod } = require('expo/config-plugins');

const PROGUARD_RULES = `
# NewPipeExtractor and the Rhino JS engine it uses to read YouTube's player code
-keep class org.mozilla.javascript.** { *; }
-keep class org.mozilla.classfile.ClassFileWriter
-dontwarn org.mozilla.javascript.tools.**
# Rhino references desktop JavaBeans and scripting APIs that Android does not ship
-dontwarn java.beans.**
-dontwarn javax.script.**
-keep class org.schabi.newpipe.extractor.** { *; }
-dontwarn org.schabi.newpipe.extractor.**
`;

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

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!current.includes('org.mozilla.javascript')) {
        fs.writeFileSync(file, current + PROGUARD_RULES);
      }
      return cfg;
    },
  ]);

  return config;
}

module.exports = withNewPipeSupport;
