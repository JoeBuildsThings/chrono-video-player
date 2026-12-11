package expo.modules.chronocrash

import android.app.Application
import android.content.Context
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/**
 * Discovered by expo-modules-autolinking (a `*Package.kt` file importing
 * `expo.modules.core.interfaces.Package`) and listed in the generated ExpoModulesPackageList.
 * MainApplication.onCreate calls ApplicationLifecycleDispatcher.onApplicationCreate, which
 * invokes every package's ApplicationLifecycleListener.onCreate: that is the earliest hook an
 * Expo module gets without editing the generated android folder.
 */
class ChronoCrashPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context?): List<ApplicationLifecycleListener> =
    listOf(CrashLifecycleListener())
}

class CrashLifecycleListener : ApplicationLifecycleListener {
  override fun onCreate(application: Application) {
    // Never let crash capture itself take the app down.
    try {
      CrashStore.install(application)
    } catch (_: Throwable) {
    }
  }
}
