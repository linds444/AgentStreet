'use server';

import { redirect } from 'next/navigation';
import { confirmationSchema } from '@/lib/account-input';
import { log } from '@/lib/logger';
import { supabaseServer } from '@/lib/supabase/server';

export async function confirmEmail(form: FormData) {
  const parsed = confirmationSchema.safeParse({ token: form.get('token'), type: form.get('type') });
  if (!parsed.success) redirect('/auth?notice=link');
  const client = await supabaseServer();
  if (!client) redirect('/auth?notice=unavailable');
  const { error } = await client.auth.verifyOtp({ token_hash: parsed.data.token, type: parsed.data.type });
  if (error) {
    log('warn', 'auth.confirmation_failed', { code: error.code, status: error.status });
    redirect('/auth?notice=link');
  }
  redirect('/dashboard');
}
