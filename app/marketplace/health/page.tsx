import { Server } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { getSyncHealth } from '@/lib/discovery/data';

export const metadata={title:'Registry synchronization'};
export const dynamic='force-dynamic';
export default async function RegistryHealth() {
  const sources=await getSyncHealth();
  const date=(value:string|null)=>value?new Date(value).toISOString().slice(0,16).replace('T',' ')+' UTC':'Unavailable';
  return <>
    <PageHeading title="Registry synchronization" description="Recent discovery runs and the status of each approved registry source." icon={Server}/>
    <div className="feature-grid health-grid">{sources?.length?sources.map(row=><Card key={row.source} className="content-card">
      <h2>{row.source}</h2><p>{row.state==='backlog'?'Syncing catalogue':row.state}</p>
      <dl><div><dt>Last attempt</dt><dd>{date(row.last_attempt)}</dd></div><div><dt>Last successful run</dt><dd>{date(row.last_success)}</dd></div></dl>
      {row.last_error&&<p className="notice error">{row.last_error}</p>}
    </Card>):<Card className="content-card"><h2>Status unavailable</h2><p>No source status could be read.</p></Card>}</div>
  </>;
}
