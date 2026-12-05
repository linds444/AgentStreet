import { ShieldCheck } from 'lucide-react';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { log } from '@/lib/logger';
import { ownerAccess, requireAccount } from '@/lib/session';

export const metadata = { title: 'Administration', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Administration() {
  const { client, user } = await requireAccount();
  if (!await ownerAccess(client, user.id)) notFound();
  const { data, error } = await client.from('system_events')
    .select('id, event_type, severity, created_at').order('created_at', { ascending: false }).limit(20);
  if (error) log('error', 'admin.events_read_failed', { code: error.code });
  return <>
    <PageHeading title="Administration" description="Owner access to recent system events." icon={ShieldCheck} />
    <Card className="content-card">
      <h2>Recent system events</h2>
      {error ? <p>System events are unavailable.</p> : data?.length ? <ul className="event-list">
        {data.map(event => <li key={event.id}>
          <strong>{event.event_type}</strong><span>{event.severity}</span>
          <time dateTime={event.created_at}>{new Date(event.created_at).toISOString()}</time>
        </li>)}
      </ul> : <p>No system events have been recorded.</p>}
    </Card>
  </>;
}
