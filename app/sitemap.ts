import type { MetadataRoute } from 'next';
import { sitemapListings } from '@/lib/discovery/data';
import { readConfig } from '@/lib/env';

export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap> {
  const config=readConfig();
  if(config.state!=='ready') return [];
  const listings=await sitemapListings();
  return [
    {url:config.origin+'/marketplace'},
    ...(listings??[]).map(listing=>({url:config.origin+'/marketplace/'+listing.slug,lastModified:listing.changed_at})),
  ];
}
