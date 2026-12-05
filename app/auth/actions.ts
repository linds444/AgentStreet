'use server';

import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { credentialsSchema } from '@/lib/account-input';
import { readConfig } from '@/lib/env';
import { log } from '@/lib/logger';
import { RateLimit } from '@/lib/rate-limit';
import { supabaseServer } from '@/lib/supabase/server';

const limiter = new RateLimit(10, 60_000, 5_000);

export async function authenticate(form: FormData) {
  const parsed = credentialsSchema.safeParse({
    email: form.get('email'), password: form.get('password'), intent: form.get('intent'),
  });
  if (!parsed.success) redirect('/auth?notice=invalid');

  const config = readConfig();
  const client = await supabaseServer();
  if (config.state !== 'ready' || !client) redirect('/auth?notice=unavailable');
  const { email, password, intent } = parsed.data;
  const key = createHash('sha256').update(email).digest('hex');
  if (!limiter.allow(key)) {
    log('warn', 'auth.rate_limited', { intent });
    redirect('/auth?notice=limited');
  }
  const result = intent === 'signup'
    ? await client.auth.signUp({ email, password, options: { emailRedirectTo: config.origin } })
    : await client.auth.signInWithPassword({ email, password });

  if (result.error) {
    log('warn', 'auth.rejected', { intent, code: result.error.code, status: result.error.status });
    if (result.error.status === 429) redirect('/auth?notice=limited');
    redirect(intent === 'signup' && result.error.status && result.error.status < 500
      ? '/auth?notice=confirm' : '/auth?notice=failed');
  }
  redirect(result.data.session ? '/dashboard' : '/auth?notice=confirm');
}
