/** Logging surface accepted by generation primitives. */
export interface GenerationLogger {
  debug(message: string, ...meta: unknown[]): void;
  info(message: string, ...meta: unknown[]): void;
  warn(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
}

/** Default logger for consumers that do not inject one. */
export const noopGenerationLogger: GenerationLogger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 } as const;
type LogLevel = keyof typeof LOG_LEVELS;

function getMinLevel(): LogLevel {
  const env = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  return env in LOG_LEVELS ? (env as LogLevel) : 'info';
}

/**
 * Console logger for internal package diagnostics. Package-local copy of
 * lib/logger.ts's createLogger — this package can't reach `@/lib/*`.
 */
export function createConsoleGenerationLogger(tag: string): GenerationLogger {
  const emit = (level: LogLevel, message: string, meta: unknown[]) => {
    if (LOG_LEVELS[level] < LOG_LEVELS[getMinLevel()]) return;
    const timestamp = new Date().toISOString();
    const fn =
      level === 'debug'
        ? console.debug
        : level === 'warn'
          ? console.warn
          : level === 'error'
            ? console.error
            : console.log;
    fn(`[${timestamp}] [${level.toUpperCase()}] [${tag}] ${message}`, ...meta);
  };

  return {
    debug: (message, ...meta) => emit('debug', message, meta),
    info: (message, ...meta) => emit('info', message, meta),
    warn: (message, ...meta) => emit('warn', message, meta),
    error: (message, ...meta) => emit('error', message, meta),
  };
}
