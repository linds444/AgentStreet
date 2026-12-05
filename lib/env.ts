import { z } from 'zod';

const endpoint = z.url().refine((value) => {
  const url = new URL(value);
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return (url.protocol === 'https:' || (loopback && url.protocol === 'http:')) && value === url.origin;
});

const schema = z.object({
  url: endpoint,
  key: z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/),
  origin: endpoint,
});

export function readConfig(env = process.env) {
  const values = {
    url: env.SUPABASE_URL,
    key: env.SUPABASE_PUBLISHABLE_KEY,
    origin: env.APP_ORIGIN,
  };
  if (!values.url && !values.key && !values.origin) return { state: 'disabled' } as const;

  const config = schema.safeParse(values);
  if (!config.success) {
    return { state: 'invalid', fields: config.error.issues.map(issue => issue.path.join('.')) } as const;
  }

  return { state: 'ready', ...config.data } as const;
}
