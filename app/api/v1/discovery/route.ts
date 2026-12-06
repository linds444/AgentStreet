import { apiLimit,apiResponse } from '@/lib/explorer/api';
import { findListings } from '@/lib/discovery/data';
import { filtersSchema,normalizeParams } from '@/lib/discovery/params';

export async function GET(request:Request) {
  const limited=await apiLimit();
  if(limited) return limited;
  const filters=filtersSchema.safeParse(normalizeParams(Object.fromEntries(new URL(request.url).searchParams)));
  if(!filters.success) return Response.json({error:'Invalid discovery filters'},{status:400});
  return apiResponse(await findListings(filters.data));
}
