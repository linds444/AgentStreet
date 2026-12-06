import { headers } from 'next/headers';
import { RateLimit } from '@/lib/rate-limit';

const limit = new RateLimit(120,60_000,10_000);

export async function apiLimit() {
  const incoming = await headers();
  const visitor = incoming.get('cf-connecting-ip') ?? 'shared';
  return limit.allow(visitor) ? null : Response.json({error:'Rate limit exceeded'},{
    status:429,headers:{'Retry-After':'60','Cache-Control':'no-store'},
  });
}

export function apiResponse(data: unknown) {
  if (data === null) return Response.json({error:'Explorer data is unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  return Response.json(data,{ headers:{ 'Cache-Control':'public, max-age=30, s-maxage=60' } });
}
