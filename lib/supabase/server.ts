import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { readConfig } from '@/lib/env';

export async function supabaseServer() {
  const config = readConfig();
  if (config.state !== 'ready') return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true, secure: config.origin.startsWith('https:') },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values) cookieStore.set(name, value, options);
        } catch {
          // The proxy refreshes cookies before rendering a Server Component.
        }
      },
    },
  });
}
