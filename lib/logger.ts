type Context = Record<string, string | number | boolean | readonly string[] | undefined>;

export function log(level: 'info' | 'warn' | 'error', event: string, context: Context = {}) {
  console[level](JSON.stringify({ level, event, time: new Date().toISOString(), ...context }));
}
