/**
 * Turns anything thrown into a plain text block for the crash file. URLs, content URIs and
 * storage paths are shortened so reports never carry stream tokens or file names.
 */

const MAX_MESSAGE = 2000;
const MAX_STACK = 12000;
const MAX_CAUSES = 5;

export function redact(text: string): string {
  return text
    .replace(/\b(https?|rtsp|rtmp|mms|wss?):\/\/([^\s/'"?#]+)[^\s'"]*/gi, '$1://$2/[removed]')
    .replace(/\b(content|file):\/\/[^\s'"]*/gi, '$1://[removed]')
    .replace(/\/(storage|sdcard|mnt\/media_rw)\/[^\s'"]*/gi, '/$1/[removed]');
}

function asError(value: unknown): { name: string; message: string; stack?: string; cause?: unknown } {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack, cause: (value as { cause?: unknown }).cause };
  }
  if (value && typeof value === 'object') {
    const v = value as { name?: unknown; message?: unknown; stack?: unknown; cause?: unknown };
    if (typeof v.message === 'string') {
      return {
        name: typeof v.name === 'string' ? v.name : 'Object',
        message: v.message,
        stack: typeof v.stack === 'string' ? v.stack : undefined,
        cause: v.cause,
      };
    }
    let json = '';
    try {
      json = JSON.stringify(value);
    } catch {
      json = Object.prototype.toString.call(value);
    }
    return { name: 'NonError', message: json };
  }
  return { name: 'NonError', message: String(value) };
}

export interface FormatOptions {
  source: string;
  isFatal: boolean;
  componentStack?: string | null;
}

export function formatError(error: unknown, opts: FormatOptions): string {
  const lines: string[] = [];
  const e = asError(error);
  lines.push(`Source: ${opts.source}`);
  lines.push(`Fatal: ${opts.isFatal ? 'yes' : 'no'}`);
  lines.push(`JS time (UTC): ${new Date().toISOString()}`);
  lines.push(`Error: ${e.name}: ${redact(e.message).slice(0, MAX_MESSAGE)}`);
  if (e.stack) {
    lines.push('JS stack:');
    lines.push(redact(e.stack).slice(0, MAX_STACK));
  }
  let cause = e.cause;
  for (let i = 0; cause != null && i < MAX_CAUSES; i++) {
    const c = asError(cause);
    lines.push(`Caused by: ${c.name}: ${redact(c.message).slice(0, MAX_MESSAGE)}`);
    if (c.stack) lines.push(redact(c.stack).slice(0, MAX_STACK / 2));
    cause = c.cause;
  }
  if (opts.componentStack) {
    lines.push('Component stack:');
    lines.push(redact(opts.componentStack).slice(0, MAX_STACK / 2));
  }
  return lines.join('\n');
}
