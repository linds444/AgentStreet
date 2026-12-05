import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export const requireAccount = cache(async () => {
  const client = await supabaseServer();
  if (!client) redirect('/auth?notice=unavailable');
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || data.user.is_anonymous) redirect('/auth');
  return { client, user: data.user };
});

export async function ownerAccess(client: Awaited<ReturnType<typeof requireAccount>>['client'], id: string) {
  const { data, error } = await client.from('platform_owners').select('user_id').eq('user_id', id).maybeSingle();
  return !error && Boolean(data);
}
