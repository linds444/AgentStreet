import { apiLimit,apiResponse } from '@/lib/explorer/api';
import { getListing,getListingHistory } from '@/lib/discovery/data';
import { slugSchema } from '@/lib/discovery/params';

export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}) {
  const limited=await apiLimit();
  if(limited) return limited;
  const {slug}=await params;
  if(!slugSchema.safeParse(slug).success) return Response.json({error:'Listing not found'},{status:404});
  const result=await getListing(slug);
  if(result.state==='missing') return Response.json({error:'Listing not found'},{status:404});
  if(result.state==='unavailable') return apiResponse(null);
  return apiResponse({...result.listing,...await getListingHistory(slug)});
}
