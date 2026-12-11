import React from 'react';
import { Alert, Pressable } from 'react-native';
import { crashNativeForTest, isCrashCaptureAvailable } from '../../modules/chrono-crash';

/**
 * Hidden test hook for crash capture, not part of the normal UI: hold the version number in
 * Settings for 3 seconds. "JS" records an unhandled promise rejection and then throws a fatal
 * JS error; "Native" throws an uncaught exception on the Android main thread. Either way the
 * app closes and the Crash report screen should appear on the next launch.
 */
export const CrashTestTrigger: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!isCrashCaptureAvailable) return <>{children}</>;

  const open = () =>
    Alert.alert('Crash test', 'The app will close. Open it again to see the report.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'JS',
        onPress: () => {
          // TypeError rejections are reported by the tracker after about 100 ms.
          void Promise.reject(new TypeError('Chrono test rejection'));
          setTimeout(() => {
            throw new Error('Chrono test crash (JS)');
          }, 1000);
        },
      },
      { text: 'Native', style: 'destructive', onPress: crashNativeForTest },
    ]);

  return (
    <Pressable onLongPress={open} delayLongPress={3000} accessible={false}>
      {children}
    </Pressable>
  );
};
