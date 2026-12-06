import { Bookmark } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { ListingCard } from '@/components/marketplace';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { listingFields,type Listing } from '@/lib/discovery/data';
import { requireAccount } from '@/lib/session';
import { toggleBookmark } from '../actions';

export const metadata={title:'Service bookmarks',robots:{index:false}};
export const dynamic="force-dynamic";
export default async function Bookmarks() {
  const {client,user}=await requireAccount();
  const {data,error}=await client.from('discovery_bookmarks').select('slug, discovery_listings('+listingFields+')')
    .eq('user_id',user.id).order('created_at',{ascending:false}).limit(50).overrideTypes<Array<{slug:string;discovery_listings:Listing|Listing[]|null}>,{merge:false}>();
  const listings=(data??[]).flatMap(row=>{
    const listing=row.discovery_listings;
    return listing ? Array.isArray(listing)?listing:[listing] : [];
  });
  return <>
    <PageHeading title="Service bookmarks" description="Your saved marketplace listings." icon={Bookmark}/>
    {listings.length?<div className="market-grid">{listings.map(listing=><div className="bookmark-card" key={listing.slug}>
      <ListingCard listing={listing}/>
      <form action={toggleBookmark}><input type="hidden" name="slug" value={listing.slug}/><input type="hidden" name="from" value="bookmarks"/>
        <Button variant="outline" name="intent" value="remove">Remove bookmark</Button></form>
    </div>)}</div>:<Card className="content-card"><h2>{error?'Bookmarks unavailable':'No bookmarks yet'}</h2>
      <p>{error?'Try again later.':'Save a listing from its marketplace detail page.'}</p></Card>}
  </>;
}
