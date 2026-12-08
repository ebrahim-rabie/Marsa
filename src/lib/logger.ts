export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|token|secret|hmac|authorization|cookie|api_?key|service_?role)/i;

function redactValue(value: unknown, depth: number): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = redactValue(val, depth + 1);
    }
  }
  return out;
}

export function redactSensitive<T>(input: T): T {
  return redactValue(input, 0) as T;
}

function emitLog(level: LogLevel, event: string, context?: Record<string, unknown>) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    service: 'marsa-platform',
    event,
    ...(context ? (redactSensitive(context) as Record<string, unknown>) : {}),
  };

  const serialized = JSON.stringify(payload);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }
}

export function logInfo(event: string, context?: Record<string, unknown>) {
  emitLog('info', event, context);
}

export function logWarn(event: string, context?: Record<string, unknown>) {
  emitLog('warn', event, context);
}

export function logError(event: string, context?: Record<string, unknown>) {
  emitLog('error', event, context);
}
