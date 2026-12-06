import { Activity, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { ExplorerAnalytics, ExplorerControls, ExplorerCoverage, ExplorerMetrics, TransactionTable } from '@/components/explorer';
import { getActivity, getHealth, getReport } from '@/lib/explorer/data';
import { filterSchema } from '@/lib/explorer/params';

export const metadata = { title:'Economy Explorer' };
export const dynamic = 'force-dynamic';

export default async function ExplorerPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params = await searchParams;
  const parsed = filterSchema.safeParse({...params,network:params.network || undefined,q:params.q || undefined});
  const filters = parsed.success ? parsed.data : filterSchema.parse({});
  const [report,health,activity] = await Promise.all([getReport(filters),getHealth(),getActivity(filters)]);
  const coverage = health?.filter(source=>!filters.network || source.network===filters.network) ?? null;
  const tableFirst = Boolean(filters.q || filters.cursor);
  return <>
    <PageHeading title="Economy Explorer" description="Explore verified x402 settlement activity on Base and Solana." icon={Activity} />
    {!parsed.success && <p className="notice error" role="alert">Use a full transaction hash, signature, or wallet address.</p>}
    <ExplorerControls filters={filters} />
    <ExplorerCoverage sources={coverage} report={report} filtered={Boolean(filters.network)} />
    {tableFirst && <TransactionTable data={activity} filters={filters} />}
    <ExplorerMetrics report={report} sources={coverage} />
    <ExplorerAnalytics report={report} filters={filters} />
    {!tableFirst && <TransactionTable data={activity} filters={filters} />}
    <p className="muted explorer-footnote">Wallet counts identify distinct addresses by network. Some settlement records cover multiple underlying payments. <Link className="text-link" href="/docs#x402">Methodology and API <ArrowUpRight size={14} /></Link></p>
  </>;
}
