import { readConfig } from '@/lib/env';
import { log } from '@/lib/logger';

export async function health() {
  const config = readConfig();

  if (config.state === 'invalid') {
    log('error', 'config.invalid', { fields: config.fields });
    return { website: 'responding', auth: 'configuration_error' } as const;
  }
  if (config.state === 'disabled') {
    return { website: 'responding', auth: 'unconfigured' } as const;
  }

  try {
    const response = await fetch(new URL('/auth/v1/health', config.url), {
      headers: { apikey: config.key },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) return { website: 'responding', auth: 'responding' } as const;
    log('warn', 'health.auth_unavailable', { status: response.status });
  } catch {
    log('warn', 'health.auth_unreachable');
  }

  return { website: 'responding', auth: 'unreachable' } as const;
}
