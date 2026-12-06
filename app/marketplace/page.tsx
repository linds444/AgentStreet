import { Store } from 'lucide-react';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { MarketplaceFilters, MarketplaceResults } from '@/components/marketplace';
import { buttonVariants } from '@/components/ui/button';
import { findListings } from '@/lib/discovery/data';
import { filtersSchema, normalizeParams } from '@/lib/discovery/params';

export const metadata={title:'API Marketplace',description:'Discover public x402 services, MCP servers, and OpenAPI endpoints.'};
export const dynamic='force-dynamic';

export default async function Marketplace({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const parsed=filtersSchema.safeParse(normalizeParams(await searchParams));
  const filters=parsed.success?parsed.data:filtersSchema.parse({});
  const result=await findListings(filters);
  return <>
    <PageHeading icon={Store} title="API Marketplace" description="Search public x402 services, MCP servers, and OpenAPI operations."/>
    <nav className="market-navigation" aria-label="Marketplace shortcuts">
      <Link className={buttonVariants({variant:'outline'})} href="/marketplace?sort=trending">Trending</Link>
      <Link className={buttonVariants({variant:'outline'})} href="/marketplace/bookmarks">Bookmarks</Link>
      <Link className={buttonVariants({variant:'outline'})} href="/marketplace/submit">Submit a service</Link>
      <Link className={buttonVariants({variant:'ghost'})} href="/marketplace/health">Registry status</Link>
    </nav>
    {!parsed.success && <p className="notice error" role="alert">Some filters were invalid. Showing the latest listings.</p>}
    <MarketplaceFilters filters={filters}/>
    <MarketplaceResults filters={filters} result={result}/>
  </>;
}
