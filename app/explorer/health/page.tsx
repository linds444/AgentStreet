import { Server } from 'lucide-react';
import { HealthCards } from '@/components/explorer';
import { PageHeading } from '@/components/page-heading';
import { getHealth } from '@/lib/explorer/data';

export const metadata = { title:'Ingestion health' };
export const dynamic = 'force-dynamic';

export default async function ExplorerHealth() {
  const sources = await getHealth();
  return <>
    <PageHeading title="Ingestion health" description="Source availability, run status, and coverage checkpoints for the Economy Explorer." icon={Server} />
    <HealthCards sources={sources} />
  </>;
}
