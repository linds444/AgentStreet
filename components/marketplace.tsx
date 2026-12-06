import { ArrowUpRight, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { type Listing, type Price } from '@/lib/discovery/data';
import { categories, networkLabels, protocolLabels, protocols, queryParams, type Filters } from '@/lib/discovery/params';
import { usdc } from '@/lib/explorer/data';

export function priceLabel(price:Price, includeNetwork=true) {
  const amount=price.unit==='USDC'?usdc(price.amount)+' USDC':price.amount+' atomic units';
  return `${price.scheme==='upto'?'Up to ':''}${amount}${includeNetwork?' · '+(networkLabels[price.network]??price.network):''}`;
}

export function Verification({value}:{value:Listing['verification']}) {
  return value==='namespace_verified'
    ? <span className="listing-badge verified"><ShieldCheck size={13} /> Namespace verified</span>
    : <span className="listing-badge">Unverified listing</span>;
}

export function ListingCard({listing,sort}:{listing:Listing;sort?:Filters['sort']}) {
  const exact=listing.pricing.filter(offer=>offer.scheme==='exact' && offer.unit==='USDC');
  const lowest=exact.reduce<Price|undefined>((current,offer)=>
    !current || BigInt(offer.amount)<BigInt(current.amount)?offer:current,undefined);
  const price=lowest??listing.pricing[0];
  return <Link className="feature-link listing-link" href={'/marketplace/'+listing.slug}><Card className="listing-card">
    <div className="listing-labels"><span className="listing-badge protocol">{protocolLabels[listing.protocol]}</span><Verification value={listing.verification} /></div>
    <h2>{listing.title}</h2><p className="listing-provider">{listing.provider}</p>
    {listing.summary && <p className="listing-summary">{listing.summary}</p>}
    <div className="listing-bottom">
      <span>{price?(exact.length>1?'From ':'')+priceLabel(price):'Price unavailable'}</span><ArrowUpRight size={15} />
    </div>
    {sort==='trending' && listing.reported_calls!==null && <p className="listing-provider">{listing.reported_calls.toLocaleString()} Bazaar-reported calls · 30 days</p>}
  </Card></Link>;
}

export function MarketplaceFilters({filters,path='/marketplace'}:{filters:Filters;path?:string}) {
  return <Card className="market-filters">
    <form action={path}>
      <div className="market-search"><label>Search services<input name="q" defaultValue={filters.q} placeholder="Service, provider, or category" maxLength={80}/></label>
        <Button>Search</Button></div>
      <div className="market-selects">
        <label>Protocol<select name="protocol" defaultValue={filters.protocol??''}><option value="">All protocols</option>
          {protocols.map(value=><option value={value} key={value}>{protocolLabels[value]}</option>)}</select></label>
        <label>Category<select name="category" defaultValue={filters.category??''}><option value="">All categories</option>
          {categories.map(value=><option key={value}>{value}</option>)}</select></label>
        <label>Network<select name="network" defaultValue={filters.network??''}><option value="">All networks</option>
          {Object.entries(networkLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
        <label>Pricing<select name="price" defaultValue={filters.price??''}><option value="">All listings</option><option value="listed">Price listed</option>
          <option value="usdc">Exact USDC offers</option><option value="unknown">Price unavailable</option></select></label>
        <label>Sort<select name="sort" defaultValue={filters.sort}><option value="recent">Recently discovered</option>
          <option value="trending">Trending</option><option value="price">Exact USDC price</option></select></label>
        <label>Verification<select name="verified" defaultValue={filters.verified??''}><option value="">All listings</option>
          <option value="true">Verified namespace</option></select></label>
      </div>
    </form>
  </Card>;
}

export function MarketplaceResults({result,filters,path='/marketplace'}:{
  result:{items:Listing[];next_offset:number|null}|null;filters:Filters;path?:string;
}) {
  return <>
    {filters.sort==='trending' && <p className="muted market-note">Ranked by 30-day call counts supplied by Bazaar. Listings without reported counts are omitted.</p>}
    {filters.sort==='price' && <p className="muted market-note">Compares registry-listed exact USDC amounts. Price may vary by network or change at the service.</p>}
    {result?.items.length ? <div className="market-grid">{result.items.map(listing=><ListingCard key={listing.slug} listing={listing} sort={filters.sort}/>)}</div> :
      <Card className="content-card"><h2>{result?'No matching services':'Discovery data unavailable'}</h2><p>{result?'Try a different search or fewer filters.':'Check the registry synchronization status.'}</p></Card>}
    {(filters.offset>0 || result?.next_offset!==null && result?.next_offset!==undefined) && <nav className="market-pagination" aria-label="Listing pages">
      {filters.offset>0 && <Link className={buttonVariants({variant:'outline'})} href={path+'?'+queryParams({...filters,offset:Math.max(0,filters.offset-filters.limit)})}><ChevronLeft size={15}/> Previous</Link>}
      {result?.next_offset!==null && result?.next_offset!==undefined && <Link className={buttonVariants({variant:'outline'})}
        href={path+'?'+queryParams({...filters,offset:result.next_offset})}>More services <ChevronRight size={15}/></Link>}
    </nav>}
  </>;
}
