/**
 * Minimal structured logger: one JSON line per event, with a fixed whitelist of operational
 * fields. API keys, prompts, user text and IP addresses can never be written because only
 * the keys below are copied. Silent under the test runner unless a sink is installed.
 */

/** Operational events worth an operator's attention. */
export type LogEvent =
  "ai_fallback" | "upstream_failure" | "internal_error" | "config_invalid" | "client_render_error";

/** Severity of a log line. */
export type LogLevel = "warn" | "error";

/** The only fields a log line may carry. */
export interface LogFields {
  readonly route?: string;
  readonly reason?: string;
  readonly code?: string;
  readonly model?: string;
  readonly durationMs?: number;
}

type LogSink = (level: LogLevel, line: string) => void;

const ALLOWED_FIELDS: ReadonlyArray<keyof LogFields> = [
  "route",
  "reason",
  "code",
  "model",
  "durationMs",
];

const consoleSink: LogSink = (level, line) => {
  if (level === "error") console.error(line);
  else console.warn(line);
};

let customSink: LogSink | null = null;

/**
 * Replaces the output sink (tests capture lines with this); `null` restores the default.
 * @param sink Receiver for formatted lines.
 */
export function setLogSink(sink: LogSink | null): void {
  customSink = sink;
}

function activeSink(): LogSink | null {
  if (customSink) return customSink;
  return process.env.VITEST ? null : consoleSink;
}

/**
 * Writes one structured log line. Unknown fields are dropped, never serialised.
 * @param level Severity.
 * @param event Event name.
 * @param fields Operational context (route, reason, error code, model, duration).
 */
export function logEvent(level: LogLevel, event: LogEvent, fields: LogFields = {}): void {
  const sink = activeSink();
  if (!sink) return;
  const safe = Object.fromEntries(
    ALLOWED_FIELDS.filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]]),
  );
  sink(level, JSON.stringify({ level, event, ...safe, ts: new Date().toISOString() }));
}

/**
 * Short, non-sensitive error code for logs: the error class name only, never its message.
 * @param error Caught value.
 */
export function errorCode(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
