import { ShieldCheck } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { health } from '@/lib/health';

export const metadata = { title: 'System status' };
export const dynamic = 'force-dynamic';

const labels = {
  responding: 'Responding',
  unconfigured: 'Unconfigured',
  unreachable: 'Unreachable',
  configuration_error: 'Configuration error',
};

export default async function StatusPage() {
  const state = await health();
  return <>
    <PageHeading title="System status" description="Current website and authentication endpoint availability." icon={ShieldCheck} />
    <div className="feature-grid">
      <Card className="content-card"><h2>Website</h2><p>{labels[state.website]}</p></Card>
      <Card className="content-card"><h2>Supabase Auth</h2><p>{labels[state.auth]}</p></Card>
      <Card className="content-card"><h2>Economy data</h2><p>Feed pending</p></Card>
    </div>
    <p className="muted mt-4">Authentication checks may be cached for up to one minute. Sign-in and database access are verified separately.</p>
  </>;
}
