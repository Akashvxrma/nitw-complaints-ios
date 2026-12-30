type Fields = Record<string, unknown>;

/** Drizzle ends a failed query's message with the values bound to it: names, ids and hashes that must not be logged. */
const withoutParams = (_key: string, value: unknown) => (typeof value === 'string' ? value.replace(/\nparams:[\s\S]*?(?=\n\s+at |\nCaused by: |$)/g, '\nparams: [removed]') : value);

function line(level: 'info' | 'error', message: string, fields: Fields): string {
  return JSON.stringify({ level, message, time: new Date().toISOString(), ...fields }, withoutParams);
}

export const logger = {
  info: (message: string, fields: Fields = {}) => console.info(line('info', message, fields)),
  error: (message: string, fields: Fields = {}) => console.error(line('error', message, fields)),
};
