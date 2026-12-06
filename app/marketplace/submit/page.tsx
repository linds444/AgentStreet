import { PlusCircle } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { requireAccount } from '@/lib/session';
import { protocols,protocolLabels } from '@/lib/discovery/params';
import { submitListing } from '../actions';

export const metadata={title:'Submit a service',robots:{index:false}};
export const dynamic="force-dynamic";
export default async function SubmitPage({searchParams}:{searchParams:Promise<{notice?:string}>}) {
  const {client,user}=await requireAccount();
  const [{data}, {notice}]=await Promise.all([
    client.from('discovery_submissions').select('id,title,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20),
    searchParams,
  ]);
  const messages:Record<string,string>={sent:'Submission received for review.',invalid:'Use a public HTTPS endpoint without credentials or query parameters.',limit:'Daily submission limit reached.',failed:'Submission unavailable. Try again.'};
  return <>
    <PageHeading title="Submit a service" description="Submit a public endpoint for free. Accepted submissions are published as unverified listings." icon={PlusCircle}/>
    <div className="feature-grid">
      <Card className="content-card"><h2>Service details</h2>
        {typeof notice==='string' && Object.hasOwn(messages,notice) && <div className="notice" role="status">{messages[notice]}</div>}
        <form className="form market-submit" action={submitListing}>
          <label>Service name<input name="title" required maxLength={160}/></label>
          <label>Endpoint URL<input name="endpoint" type="url" required maxLength={600} placeholder="https://api.example.com/service"/></label>
          <label>Protocol<select name="protocol">{protocols.map(protocol=><option value={protocol} key={protocol}>{protocolLabels[protocol]}</option>)}</select></label>
          <Button>Submit for review</Button>
        </form>
      </Card>
      <Card className="content-card"><h2>Your submissions</h2>{data?.length?<ul className="listing-data">{data.map(item=><li key={item.id}>
        <strong>{item.title}</strong><p>{item.status} · {item.created_at.slice(0,10)}</p>
      </li>)}</ul>:<p>No submissions yet.</p>}</Card>
    </div>
  </>;
}
