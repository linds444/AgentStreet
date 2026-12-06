import { ShieldCheck } from 'lucide-react';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { reviewSubmission } from '@/app/marketplace/actions';
import { log } from '@/lib/logger';
import { ownerAccess, requireAccount } from '@/lib/session';

export const metadata = { title: 'Administration', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Administration({ searchParams }: { searchParams: Promise<{ discovery?: string }> }) {
  const { client, user } = await requireAccount();
  if (!await ownerAccess(client, user.id)) notFound();
  const [{ data, error }, { data: submissions, error: submissionsError }, { discovery }] = await Promise.all([
    client.from('system_events').select('id, event_type, severity, created_at').order('created_at', { ascending: false }).limit(20),
    client.from('discovery_submissions').select('id,title,endpoint,protocol').eq('status','pending').order('created_at').limit(25),
    searchParams,
  ]);
  if (error) log('error', 'admin.events_read_failed', { code: error.code });
  return <>
    <PageHeading title="Administration" description="Review system events and marketplace submissions." icon={ShieldCheck} />
    <Card className="content-card">
      <h2>Recent system events</h2>
      {error ? <p>System events are unavailable.</p> : data?.length ? <ul className="event-list">
        {data.map(event => <li key={event.id}>
          <strong>{event.event_type}</strong><span>{event.severity}</span>
          <time dateTime={event.created_at}>{new Date(event.created_at).toISOString()}</time>
        </li>)}
      </ul> : <p>No system events have been recorded.</p>}
    </Card>
    <Card className="content-card mt-3">
      <h2>Marketplace submissions</h2>
      {discovery === 'reviewed' && <p className="notice" role="status">Submission reviewed.</p>}
      {['invalid','failed'].includes(discovery ?? '') && <p className="notice error" role="status">Submission could not be published. Review the metadata or decline it.</p>}
      {submissionsError ? <p>Submissions are unavailable.</p> : submissions?.length ? <ul className="listing-data">
        {submissions.map(item=><li key={item.id}>
          <strong>{item.title}</strong><p>{item.protocol} · <code className="listing-endpoint">{item.endpoint}</code></p>
          <form action={reviewSubmission} className="market-navigation">
            <input type="hidden" name="id" value={item.id} />
            <Button variant="outline" name="review" value="accept">Publish unverified listing</Button>
            <Button variant="ghost" name="review" value="decline">Decline</Button>
          </form>
        </li>)}
      </ul> : <p>No pending marketplace submissions.</p>}
    </Card>
  </>;
}
