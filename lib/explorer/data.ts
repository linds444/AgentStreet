import { readConfig } from '@/lib/env';
import { log } from '@/lib/logger';
import { type Filters, windows } from './params';

type Network = 'base' | 'solana';
type Aggregate = { payments: number; volume_atomic: string };
export type SourceHealth = {
  source: string; network: Network; state: 'pending' | 'ok' | 'running' | 'backlog' | 'error';
  coverage_from: string | null; covered_through: string | null; last_attempt: string | null;
  last_success: string | null; last_error: string | null;
};
export type Report = {
  window_start: string; as_of: string;
  totals: Aggregate & { transactions:number; payers:number; receivers:number; median_atomic:string | null; average_atomic:string | null };
  networks: (Aggregate & { network: Network; transactions:number })[];
  series: (Aggregate & { period: string; network: Network })[];
  services: (Aggregate & { service_id:string; name:string })[];
  categories: (Aggregate & { category:string; previous_payments:number })[];
  facilitators: (Aggregate & { facilitator:string })[];
};
export type Payment = {
  id: string; network: Network; tx_ref:string; payer:string; receiver:string; settled_at:string;
  event_index:number; amount_atomic:string; evidence:string; source:string; service_id:string | null; service_name:string | null;
  facilitator:string | null; category:string | null; submitter:string | null;
};

async function read<T>(endpoint: string, params: Record<string,string | number | undefined> = {}): Promise<T | null> {
  const config = readConfig();
  if (config.state !== 'ready') return null;
  const url = new URL('/rest/v1/rpc/' + endpoint, config.url);
  for (const [key,value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key,String(value));
  try {
    const res = await fetch(url, {headers:{ apikey:config.key },next:{ revalidate:60 },signal:AbortSignal.timeout(6500)});
    if (res.ok) return await res.json() as T;
    log('warn','explorer.read_failed',{endpoint,status:res.status});
  } catch {
    log('warn','explorer.read_unavailable',{endpoint});
  }
  return null;
}

export function getHealth() {
  return read<SourceHealth[]>('x402_health');
}

export function getReport(filters: Filters) {
  return read<Report>('x402_report',{
    p_hours: windows[filters.period], p_network: filters.network, p_wallet: filters.wallet, p_service:filters.service,
  });
}

export async function getActivity(filters: Filters) {
  const [stamp,id] = filters.cursor?.split('~') ?? [];
  const rows = await read<Payment[]>('x402_activity',{
    p_hours:windows[filters.period], p_network:filters.network, p_query:filters.q ?? filters.wallet, p_service:filters.service,
    p_before_time:stamp,p_before_id:id,p_limit:filters.limit+1,
  });
  if (!rows) return null;
  const items = rows.slice(0,filters.limit);
  const last = items.at(-1);
  return { items, next_cursor: rows.length > items.length && last ? `${last.settled_at}~${last.id}` : null };
}

export function shortened(value: string) {
  return value.length > 18 ? `${value.slice(0,8)}…${value.slice(-6)}` : value;
}

export function usdc(atomic: string | null) {
  if (atomic === null) return '—';
  const [integral,subatomic=''] = atomic.split('.');
  const units = BigInt(integral);
  const scale = BigInt(1_000_000);
  const whole = (units / scale).toLocaleString('en-US');
  const fraction = (String(units % scale).padStart(6,'0')+subatomic).replace(/0+$/,'');
  return fraction ? `${whole}.${fraction}` : whole;
}
