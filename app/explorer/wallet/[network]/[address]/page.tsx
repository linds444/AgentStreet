import { Wallet } from 'lucide-react';
import { notFound } from 'next/navigation';
import { ExplorerControls, ExplorerCoverage, ExplorerMetrics, TransactionTable } from '@/components/explorer';
import { PageHeading } from '@/components/page-heading';
import { getActivity, getHealth, getReport } from '@/lib/explorer/data';
import { filterSchema, networks, walletSchema } from '@/lib/explorer/params';

export const metadata = { title:'Wallet profile' };

export default async function WalletPage({params,searchParams}:{
  params:Promise<{network:string;address:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const {network,address} = await params;
  const parsed = walletSchema.safeParse(address);
  if (!parsed.success || !['base','solana'].includes(network) || (network==='base')!==parsed.data.startsWith('0x')) notFound();
  const result = filterSchema.safeParse({...await searchParams,network,wallet:parsed.data,service:undefined,q:undefined});
  const filters = result.success ? result.data : filterSchema.parse({network,wallet:parsed.data});
  const [report,activity,health] = await Promise.all([getReport(filters),getActivity(filters),getHealth()]);
  const coverage = health?.filter(source=>source.network===network) ?? null;
  const path = `/explorer/wallet/${network}/${parsed.data}`;
  return <>
    <PageHeading title="Wallet profile" description={`${networks[filters.network!]} · ${parsed.data}`} icon={Wallet} />
    <ExplorerControls filters={filters} path={path} search={false} />
    <ExplorerCoverage sources={coverage} report={report} filtered />
    <ExplorerMetrics report={report} sources={coverage} />
    <TransactionTable data={activity} filters={filters} path={path} />
  </>;
}
