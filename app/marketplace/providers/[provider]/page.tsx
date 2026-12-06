import { Building2 } from 'lucide-react';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { MarketplaceFilters, MarketplaceResults } from '@/components/marketplace';
import { findListings } from '@/lib/discovery/data';
import { filtersSchema, normalizeParams, providerSchema } from '@/lib/discovery/params';

export const metadata={title:'Provider profile'};
export default async function Provider({params,searchParams}:{
  params:Promise<{provider:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const {provider}=await params;
  if(!providerSchema.safeParse(provider).success) notFound();
  const request=filtersSchema.safeParse({...normalizeParams(await searchParams),provider});
  const filters=request.success?request.data:filtersSchema.parse({provider});
  const result=await findListings(filters);
  if(result && !result.items.length && !filters.q && !filters.protocol && !filters.category && !filters.offset &&
    !filters.verified && !filters.network && !filters.price && filters.sort==='recent') notFound();
  const path='/marketplace/providers/'+encodeURIComponent(provider);
  return <>
    <PageHeading icon={Building2} title={provider} description="Public listings grouped by their endpoint domain or MCP namespace."/>
    <MarketplaceFilters filters={filters} path={path}/>
    <MarketplaceResults filters={filters} path={path} result={result}/>
  </>;
}
