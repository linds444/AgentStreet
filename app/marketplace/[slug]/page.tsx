import { ArrowUpRight, Bookmark, CodeXml } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { priceLabel, Verification } from '@/components/marketplace';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getListing, getListingHistory } from '@/lib/discovery/data';
import { protocolLabels, slugSchema } from '@/lib/discovery/params';
import { supabaseServer } from '@/lib/supabase/server';
import { readConfig } from '@/lib/env';
import { publicUrl } from '@/supabase/functions/discovery-sync/metadata';
import { toggleBookmark } from '../actions';

export const dynamic='force-dynamic';
type Props={params:Promise<{slug:string}>;searchParams:Promise<{notice?:string}>};

export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {slug}=await params;
  if(!slugSchema.safeParse(slug).success) return {robots:{index:false}};
  const result=await getListing(slug);
  const config=readConfig();
  return result.state==='found'?{title:result.listing.title,description:result.listing.summary??undefined,
    ...(config.state==='ready' && {alternates:{canonical:config.origin+'/marketplace/'+slug}})}:{title:'Service listing',robots:{index:false}};
}

export default async function ListingDetail({params,searchParams}:Props) {
  const {slug}=await params;
  if(!slugSchema.safeParse(slug).success) notFound();
  const result=await getListing(slug);
  if(result.state==='missing') notFound();
  if(result.state==='unavailable') return <Card className="content-card"><h2>Listing unavailable</h2><p>Discovery data could not be loaded.</p></Card>;
  const {listing}=result;
  const [history,client,notice]=await Promise.all([getListingHistory(slug),supabaseServer(),searchParams]);
  const user=client?(await client.auth.getUser()).data.user:null;
  const bookmark=user && client
    ? (await client.from('discovery_bookmarks').select('slug').eq('user_id',user.id).eq('slug',slug).maybeSingle()).data : null;
  const docs=publicUrl(listing.docs_url);
  const date=(value:string|null)=>value?new Date(value).toISOString().slice(0,10):'Unavailable';
  return <>
    <PageHeading icon={CodeXml} title={listing.title} description={listing.summary??'Public service listing with registry provenance.'}/>
    <div className="listing-detail-actions">
      <span className="listing-badge protocol">{protocolLabels[listing.protocol]}</span><Verification value={listing.verification}/>
      <Link className="text-link" href={'/marketplace/providers/'+encodeURIComponent(listing.provider)}>{listing.provider} <ArrowUpRight size={14}/></Link>
      {user&&!user.is_anonymous?<form action={toggleBookmark}><input type="hidden" name="slug" value={slug}/>
        <Button variant="outline" name="intent" value={bookmark?'remove':'add'}><Bookmark size={15}/>{bookmark?'Remove bookmark':'Bookmark'}</Button></form>:
        <Link className="text-link" href="/auth">Sign in to bookmark</Link>}
    </div>
    {notice.notice==='bookmark' && <p className="notice error" role="alert">Bookmark change failed. Try again.</p>}
    <div className="feature-grid listing-detail-grid">
      <Card className="content-card"><h2>Endpoint and documentation</h2>
        <p className="listing-endpoint">{listing.endpoint?<code>{[listing.method,listing.endpoint].filter(Boolean).join(' ')}</code>:'Public remote endpoint unavailable.'}</p>
        <p>Category · {listing.category}</p>
        {docs && <a className="text-link" href={docs} rel="nofollow noreferrer">Provider documentation <ArrowUpRight size={14}/></a>}
      </Card>
      <Card className="content-card"><h2>Published offers</h2>
        {listing.pricing.length?<ul className="listing-data">{listing.pricing.map((offer,index)=><li key={index}>
          <strong>{priceLabel(offer)}</strong>{!offer.unit && <p>Asset · <code className="listing-endpoint">{offer.asset}</code></p>}
        </li>)}</ul>:<p>No pricing supplied by the registry.</p>}
      </Card>
      {([['Input schema',listing.input_schema],['Output schema',listing.output_schema]] as const).map(([title,value])=>
        <Card className="content-card" key={title}><h2>{title}</h2>
          {value?<pre className="listing-schema"><code>{JSON.stringify(value,null,2)}</code></pre>:<p>Schema unavailable from the source.</p>}
        </Card>)}
      <Card className="content-card"><h2>Registry provenance</h2>
        <p>Last observed · {date(listing.last_seen)}</p>
        {history.provenance?.length?<ul className="listing-data">{history.provenance.map((item,index)=><li key={index}>
          <strong>{item.source}</strong><p>First observed {date(item.first_seen)} · Upstream updated {date(item.upstream_updated)}</p>
        </li>)}</ul>:<p>Source history unavailable.</p>}
      </Card>
      <Card className="content-card"><h2>Metadata changes</h2>
        {history.changes?.length?<ul className="listing-data">{history.changes.map((item,index)=><li key={index}>
          <strong>{item.event==='discovered'?'Discovered':'Metadata changed'}</strong><p>{date(item.observed_at)} · {item.source}</p>
        </li>)}</ul>:<p>No change history available.</p>}
      </Card>
    </div>
  </>;
}
