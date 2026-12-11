import React, { useState } from 'react';
import { clearLastCrash, readExitReport, readJsEvents, readLastCrash } from '../../modules/chrono-crash';
import { CrashBoundary } from './CrashBoundary';
import { ReportView } from './ReportView';

/** Builds the report shown on launch, or null when the last session ended normally. */
function readPendingReport(): string | null {
  try {
    const crash = readLastCrash();
    const exits = readExitReport();
    if (!crash && !exits) return null;
    const parts: string[] = [];
    if (crash) parts.push(crash.trim());
    if (exits) parts.push(exits.trim());
    const events = readJsEvents();
    if (events) parts.push(`Recent non fatal errors (oldest first)\n${events.trim()}`);
    return parts.join('\n\n==========\n\n');
  } catch {
    return null;
  }
}

/**
 * Root wrapper: shows the crash report from the previous session (if any) before the app,
 * then renders the app inside an error boundary.
 */
export const CrashRoot: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<string | null>(readPendingReport);

  if (pending) {
    return (
      <ReportView
        title="Crash report"
        subtitle="The app closed unexpectedly last time. Copy this report and send it to the developer."
        report={pending}
        action={{
          label: 'Close',
          hint: 'Deletes this report and opens the app',
          onPress: () => {
            clearLastCrash();
            setPending(null);
          },
        }}
      />
    );
  }

  return <CrashBoundary>{children}</CrashBoundary>;
};
