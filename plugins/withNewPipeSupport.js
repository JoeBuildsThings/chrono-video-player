const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withProjectBuildGradle, withDangerousMod } = require('expo/config-plugins');

const PROGUARD_RULES = `
# Rules for NewPipeExtractor, taken from the NewPipe app (app/proguard-rules.pro)
-keep class org.schabi.newpipe.extractor.** { *; }
-keep class org.schabi.newpipe.extractor.timeago.patterns.** { *; }
# Rhino and the Rhino script engine, used to read YouTube's player code
-keep class org.mozilla.javascript.* { *; }
-keep class org.mozilla.javascript.** { *; }
-keep class org.mozilla.javascript.engine.** { *; }
-keep class org.mozilla.classfile.ClassFileWriter
-dontwarn org.mozilla.javascript.JavaToJSONConverters
-dontwarn org.mozilla.javascript.tools.**
-keep class javax.script.** { *; }
-dontwarn javax.script.**
-keep class jdk.dynalink.** { *; }
-dontwarn jdk.dynalink.**
-dontwarn java.beans.**
# OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
-keepclassmembers class * implements java.io.Serializable {
    static final long serialVersionUID;
    !static !transient <fields>;
    private void writeObject(java.io.ObjectOutputStream);
    private void readObject(java.io.ObjectInputStream);
}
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
