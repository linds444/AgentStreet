import { ArrowUpRight, LayoutDashboard } from 'lucide-react';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { log } from '@/lib/logger';
import { ownerAccess, requireAccount } from '@/lib/session';
import { saveProfile, signOut } from './actions';

export const metadata = { title: 'Dashboard', robots: { index: false } };
export const dynamic = 'force-dynamic';

const notices: Record<string, string> = {
  saved: 'Display name saved.',
  invalid: 'Enter a display name between 1 and 60 characters.',
  limited: 'Too many changes. Try again later.',
  failed: 'Could not save your display name.',
  signout: 'Could not sign out. Please retry.',
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { client, user } = await requireAccount();
  const [{ data, error }, owner, { notice }] = await Promise.all([
    client.from('profiles').select('display_name').eq('id', user.id).single(),
    ownerAccess(client, user.id), searchParams,
  ]);
  if (error) log('error', 'profile.read_failed', { code: error.code });
  const message = typeof notice === 'string' && Object.hasOwn(notices, notice) ? notices[notice] : null;
  return <>
    <PageHeading title="Dashboard" description="Manage your AgentStreet account." icon={LayoutDashboard} />
    <div className="content-stack">
      <Card className="content-card form-card">
        <h2>Profile</h2><p>{user.email}</p>
        {message && <div className="notice" role="status">{message}</div>}
        {data ? <form className="form" action={saveProfile}>
          <label>Display name<input name="display_name" required maxLength={60} defaultValue={data.display_name} /></label>
          <Button>Save profile</Button>
        </form> : <p>Profile information is unavailable.</p>}
        {owner && <Link className="text-link" href="/admin">Administration <ArrowUpRight size={14} /></Link>}
      </Card>
      <Card className="content-card form-card">
        <h2>Session</h2><form className="form" action={signOut}><Button variant="outline">Sign out</Button></form>
      </Card>
    </div>
  </>;
}
