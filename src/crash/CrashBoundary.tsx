import React from 'react';
import { writeJsCrash } from '../../modules/chrono-crash';
import { formatError } from './formatError';
import { ReportView } from './ReportView';

interface Props {
  children: React.ReactNode;
}

interface State {
  report: string | null;
}

/**
 * Catches render and lifecycle errors anywhere below it. The error is also written to the
 * crash file, so it is shown again on next launch if the user closes the app from here.
 */
export class CrashBoundary extends React.Component<Props, State> {
  state: State = { report: null };

  static getDerivedStateFromError(error: unknown): State {
    try {
      return { report: formatError(error, { source: 'error boundary', isFatal: false }) };
    } catch {
      return { report: 'Unknown error' };
    }
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    try {
      const report = formatError(error, {
        source: 'error boundary',
        isFatal: false,
        componentStack: info?.componentStack ?? null,
      });
      writeJsCrash(report);
      this.setState({ report });
    } catch {
      // ignore
    }
  }

  private retry = () => this.setState({ report: null });

  render() {
    if (this.state.report != null) {
      return (
        <ReportView
          title="Something went wrong"
          subtitle="This screen failed to load. Copy the details for the developer, then try again."
          report={this.state.report}
          action={{ label: 'Try again', hint: 'Reloads the app screens', onPress: this.retry }}
        />
      );
    }
    return this.props.children;
  }
}
