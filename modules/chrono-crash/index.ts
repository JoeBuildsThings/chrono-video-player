import { requireOptionalNativeModule } from 'expo-modules-core';

interface ChronoCrashNative {
  readLastCrash(): string | null;
  clearLastCrash(): void;
  writeJsCrash(text: string): void;
  appendJsEvent(text: string): void;
  readJsEvents(): string | null;
  readExitReport(): string | null;
  crashNativeForTest(): void;
}

function load(): ChronoCrashNative | null {
  try {
    return requireOptionalNativeModule<ChronoCrashNative>('ChronoCrash');
  } catch {
    return null;
  }
}

/**
 * Null in Expo Go, on iOS, on web, or anywhere the native module is not compiled in.
 * Every wrapper below is a no op in that case and never throws.
 */
const native = load();

export const isCrashCaptureAvailable = native != null;

function call<T>(fn: (m: ChronoCrashNative) => T, fallback: T): T {
  if (!native) return fallback;
  try {
    return fn(native);
  } catch {
    return fallback;
  }
}

/** Last JS fatal or Java/Kotlin uncaught exception report, or null. */
export const readLastCrash = (): string | null => call((m) => m.readLastCrash(), null);

/** Deletes the crash file and the non fatal log, and marks Android exit records as seen. */
export const clearLastCrash = (): void => call((m) => m.clearLastCrash(), undefined);

/** Synchronous write, safe to call from a fatal error handler right before the process dies. */
export const writeJsCrash = (text: string): void => call((m) => m.writeJsCrash(text), undefined);

/** Appends to a small capped log of non fatal errors and unhandled promise rejections. */
export const appendJsEvent = (text: string): void => call((m) => m.appendJsEvent(text), undefined);

export const readJsEvents = (): string | null => call((m) => m.readJsEvents(), null);

/**
 * Abnormal exits Android recorded since the last clear (native crashes, ANRs, low memory kills
 * while visible). Android 11 and newer only; null otherwise.
 */
export const readExitReport = (): string | null => call((m) => m.readExitReport(), null);

/** Test only: throws an uncaught exception on the Android main thread. */
export const crashNativeForTest = (): void => call((m) => m.crashNativeForTest(), undefined);
