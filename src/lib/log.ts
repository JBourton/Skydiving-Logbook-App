// the 1 way server code writes to the logs: 1 JSON object per line, with the time & level, which
// Vercel's runtime logs keep & can search. Pino will replace the inside of this (it's on the roadmap)
// without any caller changing, so pass a short message & a context object, & never use console directly.

type LogLevel = 'info' | 'warn' | 'error'

type LogContext = Record<string, unknown>

// an Error turns into {} in JSON, so I keep the 2 parts worth reading
function readable(value: unknown): unknown {
  return value instanceof Error ? { name: value.name, message: value.message } : value
}

function write(level: LogLevel, message: string, context: LogContext): void {
  const fields = Object.fromEntries(Object.entries(context).map(([key, value]) => [key, readable(value)]))
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields })
  // the only console calls in the app, since this file is the logger
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.info(line)
}

export const log = {
  info: (message: string, context: LogContext = {}) => write('info', message, context),
  warn: (message: string, context: LogContext = {}) => write('warn', message, context),
  error: (message: string, context: LogContext = {}) => write('error', message, context),
}
