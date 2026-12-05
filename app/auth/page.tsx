import { Fingerprint } from 'lucide-react';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { readConfig } from '@/lib/env';
import { authenticate } from './actions';

export const metadata = { title: 'Account access' };
export const dynamic = 'force-dynamic';

const notices: Record<string, string> = {
  invalid: 'Enter a valid email and a password of at least 12 characters (up to 72 bytes).',
  unavailable: 'Account access is currently unavailable.',
  limited: 'Too many attempts. Try again later.',
  failed: 'Account access failed. Check your credentials and email confirmation, then try again.',
  confirm: 'If registration is available for this address, check your email for a confirmation link.',
  link: 'This confirmation link is invalid or expired.',
  signedout: 'You are signed out.',
};

export default async function AuthPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const message = typeof notice === 'string' && Object.hasOwn(notices, notice) ? notices[notice] : null;
  const ready = readConfig().state === 'ready';
  return <>
    <PageHeading title="Account access" description="Sign in or create an AgentStreet account." icon={Fingerprint} />
    <Card className="content-card form-card">
      <h2>Access your workspace</h2>
      {message && <div role="status" className="notice">{message}</div>}
      {ready ? <form className="form" action={authenticate}>
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required minLength={12} maxLength={72} /></label>
        <div className="hero-actions">
          <Button name="intent" value="signin">Sign in</Button>
          <Button name="intent" value="signup" variant="outline">Create account</Button>
        </div>
      </form> : <><p>Account access is unavailable in this environment. Public pages are available.</p>
        <Link href="/status" className="text-link">Check system status</Link></>}
    </Card>
  </>;
}
