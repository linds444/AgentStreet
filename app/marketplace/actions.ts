'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAccount, ownerAccess } from '@/lib/session';
import { protocols, slugSchema } from '@/lib/discovery/params';
import { plain, publicUrl } from '@/supabase/functions/discovery-sync/metadata';
import { log } from '@/lib/logger';

export async function toggleBookmark(form:FormData) {
  const slug=slugSchema.safeParse(form.get('slug'));
  if (!slug.success) redirect('/marketplace');
  const {client,user}=await requireAccount();
  const boundary=client.from('discovery_bookmarks');
  const removing=form.get('intent')==='remove';
  const result=removing
    ? await boundary.delete().eq('user_id',user.id).eq('slug',slug.data)
    : await boundary.insert({user_id:user.id,slug:slug.data});
  if (result.error && result.error.code!=='23505') {
    log('warn','discovery.bookmark_failed',{code:result.error.code});
    redirect('/marketplace/'+slug.data+'?notice=bookmark');
  }
  revalidatePath('/marketplace/bookmarks');
  revalidatePath('/marketplace/'+slug.data);
  if (form.get('from')==='bookmarks') redirect('/marketplace/bookmarks');
  redirect('/marketplace/'+slug.data);
}

export async function submitListing(form:FormData) {
  const {client}=await requireAccount();
  const title=plain(form.get('title'),160);
  const endpoint=publicUrl(form.get('endpoint'));
  const protocol=z.enum(protocols).safeParse(form.get('protocol'));
  if (!title || title.includes('[redacted]') || !endpoint || !protocol.success) redirect('/marketplace/submit?notice=invalid');
  const {error}=await client.rpc('discovery_submit',{p_title:title,p_endpoint:endpoint,p_protocol:protocol.data});
  if (error) {
    log('warn','discovery.submission_failed',{code:error.code});
    redirect(error.message==='Daily submission limit reached'?'/marketplace/submit?notice=limit':'/marketplace/submit?notice=failed');
  }
  redirect('/marketplace/submit?notice=sent');
}

export async function reviewSubmission(form:FormData) {
  const {client,user}=await requireAccount();
  if (!await ownerAccess(client,user.id)) redirect('/dashboard');
  const id=z.uuid().safeParse(form.get('id'));
  const action=z.enum(['accept','decline']).safeParse(form.get('review'));
  if (!id.success || !action.success) redirect('/admin');
  if (action.data==='accept') {
    const {data}=await client.from('discovery_submissions').select('endpoint,title').eq('id',id.data).maybeSingle();
    if (!data || !publicUrl(data.endpoint) || plain(data.title,160).includes('[redacted]')) redirect('/admin?discovery=invalid');
  }
  const {error}=await client.rpc('discovery_review',{p_id:id.data,p_accept:action.data==='accept'});
  if (error) {
    log('warn','discovery.review_failed',{code:error.code});
    redirect('/admin?discovery=failed');
  }
  revalidatePath('/marketplace');
  redirect('/admin?discovery=reviewed');
}
