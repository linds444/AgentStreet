import { readConfig } from '@/lib/env';
import { log } from '@/lib/logger';
import { type Filters } from './params';

export type Price={amount:string;network:string;asset:string;scheme:string;unit:string|null};
export type Listing={
  slug:string;title:string;summary:string|null;provider:string;endpoint:string|null;docs_url?:string|null;
  protocol:'x402'|'mcp'|'openapi'|'http';method:string|null;category:string;networks:string[];
  pricing:Price[];verification:'unverified'|'namespace_verified';reported_calls:number|null;
  created_at:string;changed_at:string;last_seen:string;input_schema?:unknown;output_schema?:unknown;
};
export type Provenance={source:string;first_seen:string;last_seen:string;upstream_updated:string|null};
export type Change={source:string;event:string;observed_at:string};
export type SyncHealth={source:string;state:string;last_attempt:string|null;last_success:string|null;last_error:string|null};
export const listingFields='slug,title,summary,provider,endpoint,docs_url,protocol,method,category,networks,pricing,verification,reported_calls,created_at,changed_at,last_seen,input_schema,output_schema';

async function fetchData<T>(path:string,query:Record<string,string|number|undefined>={}):Promise<T|null> {
  const config=readConfig();
  if (config.state!=='ready') return null;
  const url=new URL('/rest/v1/'+path,config.url);
  for (const [field,value] of Object.entries(query)) if(value!==undefined) url.searchParams.set(field,String(value));
  try {
    const result=await fetch(url,{headers:{apikey:config.key},next:{revalidate:60},signal:AbortSignal.timeout(6500)});
    if (result.ok) return await result.json() as T;
    log('warn','discovery.read_failed',{route:path,status:result.status});
  } catch { log('warn','discovery.read_unavailable',{route:path}); }
  return null;
}

export async function findListings(filters:Filters) {
  const rows=await fetchData<Listing[]>('rpc/discovery_search',{
    p_query:filters.q,p_protocol:filters.protocol,p_category:filters.category,p_network:filters.network,p_verified:filters.verified,
    p_sort:filters.sort,p_provider:filters.provider,p_offset:filters.offset,p_limit:filters.limit+1,p_price:filters.price,
  });
  if (!rows) return null;
  const next=filters.offset+filters.limit;
  return {items:rows.slice(0,filters.limit),next_offset:rows.length>filters.limit && next<=2000?next:null};
}

export async function getListing(slug:string) {
  const rows=await fetchData<Listing[]>('discovery_listings',{slug:'eq.'+slug,select:listingFields,limit:1});
  return rows===null?{state:'unavailable'} as const:rows[0]?{state:'found',listing:rows[0]} as const:{state:'missing'} as const;
}

export async function getListingHistory(slug:string) {
  const [provenance,changes]=await Promise.all([
    fetchData<Provenance[]>('discovery_provenance',{slug:'eq.'+slug,select:'source,first_seen,last_seen,upstream_updated',order:'last_seen.desc',limit:12}),
    fetchData<Change[]>('discovery_changes',{slug:'eq.'+slug,select:'source,event,observed_at',order:'observed_at.desc',limit:10}),
  ]);
  return {provenance,changes};
}

export function getSyncHealth() {
  return fetchData<SyncHealth[]>('discovery_sync_health',{select:'*',order:'source.asc'});
}

export function sitemapListings() {
  return fetchData<{slug:string;changed_at:string}[]>('discovery_listings',{select:'slug,changed_at',order:'last_seen.desc,slug',limit:2000});
}
