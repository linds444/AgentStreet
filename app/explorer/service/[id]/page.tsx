import { Store } from 'lucide-react';
import { notFound } from 'next/navigation';
import { ExplorerControls, ExplorerCoverage, ExplorerMetrics, TransactionTable } from '@/components/explorer';
import { PageHeading } from '@/components/page-heading';
import { getActivity, getHealth, getReport } from '@/lib/explorer/data';
import { filterSchema, serviceSchema } from '@/lib/explorer/params';

export const metadata = { title:'Service profile' };

export default async function ServicePage({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const {id} = await params;
  if (!serviceSchema.safeParse(id).success) notFound();
  const result = filterSchema.safeParse({period:'history',...await searchParams,service:id,wallet:undefined,q:undefined});
  const filters = result.success ? result.data : filterSchema.parse({period:'history',service:id});
  const [report,activity,health] = await Promise.all([getReport(filters),getActivity(filters),getHealth()]);
  const name = report?.services[0]?.name ?? activity?.items[0]?.service_name;
  const path = '/explorer/service/'+id;
  return <>
    <PageHeading title={name ?? 'Service profile'} description="Settlements linked to this service through source attribution and on-chain verification." icon={Store} />
    <ExplorerControls filters={filters} path={path} search={false} />
    <ExplorerCoverage sources={health} report={report} />
    <ExplorerMetrics report={report} sources={health} />
    <TransactionTable data={activity} filters={filters} path={path} />
  </>;
}
