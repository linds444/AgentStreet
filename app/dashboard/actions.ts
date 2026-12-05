'use server';

import { redirect } from 'next/navigation';
import { profileSchema } from '@/lib/account-input';
import { log } from '@/lib/logger';
import { requireAccount } from '@/lib/session';
import { RateLimit } from '@/lib/rate-limit';

const limiter = new RateLimit(10, 60_000, 5_000);

export async function saveProfile(form: FormData) {
  const { client, user } = await requireAccount();
  const name = profileSchema.safeParse(form.get('display_name'));
  if (!name.success) redirect('/dashboard?notice=invalid');
  if (!limiter.allow(user.id)) redirect('/dashboard?notice=limited');

  const { error, data } = await client.from('profiles').update({ display_name: name.data }).eq('id', user.id).select('id').maybeSingle();
  if (error || !data) {
    log('error', 'profile.update_failed', { code: error?.code });
    redirect('/dashboard?notice=failed');
  }
  log('info', 'profile.updated');
  redirect('/dashboard?notice=saved');
}

export async function signOut() {
  const { client } = await requireAccount();
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) {
    log('warn', 'auth.signout_failed', { code: error.code });
    redirect('/dashboard?notice=signout');
  }
  redirect('/auth?notice=signedout');
}
