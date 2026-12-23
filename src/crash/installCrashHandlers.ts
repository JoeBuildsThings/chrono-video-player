import { appendJsEvent, writeJsCrash } from '../../modules/chrono-crash';
import { formatError } from './formatError';

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

interface ErrorUtilsLike {
  getGlobalHandler(): GlobalHandler | undefined;
  setGlobalHandler(handler: GlobalHandler): void;
}

/** Options of the `promise` rejection tracker that Hermes exposes through HermesInternal. */
interface RejectionTrackingOptions {
  allRejections: boolean;
  onUnhandled: (id: number, rejection: unknown) => void;
  onHandled: (id: number) => void;
}

interface HermesInternalLike {
  hasPromise?: () => boolean;
  enablePromiseRejectionTracker?: (options: RejectionTrackingOptions) => void;
}

interface CrashGlobals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesInternalLike | null;
  __chronoCrashInstalled?: boolean;
}

const g = globalThis as unknown as CrashGlobals;

function installGlobalHandler(): void {
  const errorUtils = g.ErrorUtils;
  if (!errorUtils || typeof errorUtils.setGlobalHandler !== 'function') return;
  const previous = errorUtils.getGlobalHandler?.();

  errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    try {
      const fatal = Boolean(isFatal);
      const text = formatError(error, { source: 'global JS handler', isFatal: fatal });
      // Fatal: written synchronously before React Native tears the app down.
      if (fatal) writeJsCrash(text);
      else appendJsEvent(text);
    } catch {
      // Recording must never mask the original error.
    }
    previous?.(error, isFatal);
  });
}

/**
 * React Native only enables Hermes promise rejection tracking in __DEV__
 * (node_modules/react-native/Libraries/Core/polyfillPromise.js), so release builds drop
 * unhandled rejections silently. Enable it here for release only: calling it again in dev
 * would replace the LogBox warnings React Native already installs.
 */
function installRejectionTracking(): void {
  if (__DEV__) return;
  const hermes = g.HermesInternal;
  if (!hermes?.hasPromise?.() || typeof hermes.enablePromiseRejectionTracker !== 'function') return;

  hermes.enablePromiseRejectionTracker({
    allRejections: true,
    onUnhandled: (id, rejection) => {
      try {
        appendJsEvent(formatError(rejection, { source: `unhandled promise rejection ${id}`, isFatal: false }));
      } catch {
        // ignore
      }
    },
    onHandled: (id) => {
      try {
        appendJsEvent(`Promise rejection ${id} was handled later`);
      } catch {
        // ignore
      }
    },
  });
}

/** Idempotent. Call before registerRootComponent; never throws. */
export function installCrashHandlers(): void {
  if (g.__chronoCrashInstalled) return;
  g.__chronoCrashInstalled = true;
  try {
    installGlobalHandler();
  } catch {
    // ignore
  }
  try {
    installRejectionTracking();
  } catch {
    // ignore
  }
}
