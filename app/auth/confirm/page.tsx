import { MailCheck } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { confirmationSchema } from '@/lib/account-input';
import { confirmEmail } from './actions';

export const metadata = { title: 'Confirm email', referrer: 'no-referrer', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function ConfirmPage({ searchParams }: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash, type } = await searchParams;
  const parsed = confirmationSchema.safeParse({ token: token_hash, type });
  return <>
    <PageHeading title="Confirm email" description="Continue to verify your AgentStreet email address." icon={MailCheck} />
    <Card className="content-card">
      {parsed.success ? <form action={confirmEmail}>
        <input type="hidden" name="token" value={parsed.data.token} />
        <input type="hidden" name="type" value={parsed.data.type} />
        <Button>Confirm email</Button>
      </form> : <p>This confirmation link is invalid.</p>}
    </Card>
  </>;
}
