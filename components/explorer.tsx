import { Activity, ArrowUpRight, BarChart3, ChevronRight, Clock, Database, Globe, Server, Wallet } from 'lucide-react';
import Link from 'next/link';
import { ExplorerChart } from './explorer-chart';
import { Card } from './ui/card';
import { Button, buttonVariants } from './ui/button';
import { shortened, usdc, type Payment, type Report, type SourceHealth } from '@/lib/explorer/data';
import { filterParams, networks, windowLabels, type Filters } from '@/lib/explorer/params';

export function ExplorerControls({ filters, path = '/explorer', search = true }: {filters:Filters; path?:string; search?:boolean}) {
  return <Card className="explorer-controls">
    <nav aria-label="Time range" className="time-range">
      {Object.entries(windowLabels).map(([period,label]) => <Link key={period} aria-current={period===filters.period?'true':undefined}
        href={path + '?' + filterParams({...filters,period:period as Filters['period'],cursor:undefined})}>{label}</Link>)}
    </nav>
    {search && <form action="/explorer" className="explorer-search">
      <input name="period" type="hidden" value={filters.period} />
      <select name="network" aria-label="Network" defaultValue={filters.network ?? ''}>
        <option value="">All networks</option><option value="base">Base</option><option value="solana">Solana</option>
      </select>
      <input name="q" aria-label="Transaction or wallet" placeholder="Transaction hash or wallet address" defaultValue={filters.q} maxLength={90} />
      <Button variant="outline">Search</Button>
    </form>}
  </Card>;
}

export function ExplorerCoverage({ sources, report, filtered }: {sources:SourceHealth[]|null;report:Report|null;filtered?:boolean}) {
  const usable = sources?.filter(source=>source.coverage_from && source.covered_through);
  const selected = usable ?? [];
  const stale = selected.some(source=>Date.parse(source.covered_through!) < (report ? Date.parse(report.as_of) : Date.now())-35*60*1000);
  const partial = !report || !selected.length || selected.some(source=>Date.parse(source.coverage_from!) > Date.parse(report.window_start)) ||
    (!filtered && new Set(selected.map(source=>source.network)).size < 2);
  return <Card className="coverage-panel">
    <span className="empty-icon"><Clock size={18} /></span>
    <div><strong>{!report || !selected.length ? 'Coverage unavailable' : stale ? 'Delayed source coverage' : partial ? 'Partial coverage' : 'Covered protocol sources'}</strong>
      <p>{!report || !selected.length ? 'Verified settlements appear when a source completes a scan.' :
        'Metrics cover the indexed settlement paths. Check source freshness and coverage before comparing networks or time windows.'}</p></div>
    <Link className="text-link" href="/explorer/health">Ingestion health <ArrowUpRight size={14} /></Link>
  </Card>;
}

export function ExplorerMetrics({ report, sources }: {report:Report|null;sources:SourceHealth[]|null}) {
  const totals = report?.totals;
  const available = sources?.some(source=>source.coverage_from && source.covered_through) || Boolean(totals?.payments);
  const metrics = [
    {title:'Verified volume', icon:Activity, value:totals && usdc(totals.volume_atomic), note:'USDC settled'},
    {title:'Transactions', icon:Database, value:totals?.transactions.toLocaleString(), note:'Unique chain transaction IDs'},
    {title:'Paying wallets', icon:Wallet, value:totals?.payers.toLocaleString(), note:'Unique addresses by network'},
    {title:'Receiving wallets', icon:Wallet, value:totals?.receivers.toLocaleString(), note:'Unique addresses by network'},
    {title:'Average settlement', icon:BarChart3, value:totals && usdc(totals.average_atomic), note:'USDC per settlement record'},
    {title:'Median settlement', icon:BarChart3, value:totals && usdc(totals.median_atomic), note:'USDC per settlement record'},
  ];
  return <dl className="metric-grid explorer-metrics">
    {metrics.map(({title,icon:Icon,value,note}) => <Card className="metric" key={title}>
      <dt><Icon size={16} />{title}</dt><dd><span>{available && value ? value : '—'}</span><small>{note}</small></dd>
    </Card>)}
  </dl>;
}

function Ranking({title,list,empty}:{title:string;list:{label:string;value:string;href?:string;detail?:string}[];empty:string}) {
  return <Card className="content-card ranking"><h2>{title}</h2>
    {list.length ? <ul>{list.map(item=><li key={item.href ?? item.label}>
      <div>{item.href ? <Link className="text-link" href={item.href}>{item.label}</Link> : item.label}{item.detail && <small>{item.detail}</small>}</div>
      <strong>{item.value}</strong>
    </li>)}</ul> : <p>{empty}</p>}
  </Card>;
}

export function ExplorerAnalytics({ report, filters }: {report:Report|null;filters:Filters}) {
  return <>
    <Card className="chart-panel">
      <div className="chart-heading"><div><h3>Historical settlement volume</h3><p className="muted">USDC by network · UTC</p></div>
        <div className="chart-key"><span>Base</span><span>Solana</span></div>
      </div>
      {report?.series.length ? <ExplorerChart series={report.series} hourly={filters.period==='24h'} /> :
        <div className="chart-empty"><div><span className="empty-icon"><BarChart3 size={21} /></span><strong>No verified settlements in this view</strong><p>Change the time window or check source coverage.</p></div></div>}
    </Card>
    <div className="feature-grid explorer-rankings">
      <Ranking title="Network comparison" empty="No indexed settlements in this window." list={(report?.networks??[]).map(n=>({
        label:networks[n.network],value:usdc(n.volume_atomic)+' USDC',detail:`${n.transactions.toLocaleString()} transactions`,
      }))} />
      <Ranking title="Top attributed services" empty="No service attribution is verified for these settlements." list={(report?.services??[]).map(s=>({
        label:s.name,value:usdc(s.volume_atomic)+' USDC',href:'/explorer/service/'+s.service_id,detail:`${s.payments} settlement records`,
      }))} />
      <Ranking title="Trending categories" empty="No attributed service categories in this window." list={(report?.categories??[]).toSorted((a,b)=>(b.payments-b.previous_payments)-(a.payments-a.previous_payments)).map(c=>({
        label:c.category,value:String(c.payments),detail:`${c.previous_payments} indexed in the preceding window`,
      }))} />
      <Ranking title="Facilitator activity" empty="No independently attributed facilitators in this window." list={(report?.facilitators??[]).map(f=>({
        label:f.facilitator,value:usdc(f.volume_atomic)+' USDC',detail:`${f.payments} settlement records`,
      }))} />
    </div>
  </>;
}

const proofLabels: Record<string,string> = {
  protocol_contract:'x402 contract',protocol_program:'x402 program',attested_settlement:'Source attestation + chain',
};

export function TransactionTable({ data, filters, path='/explorer' }: {
  data:{items:Payment[];next_cursor:string|null}|null; filters:Filters; path?:string;
}) {
  return <Card className="chart-panel explorer-activity">
    <div className="chart-heading"><div><h3>{filters.q ? 'Search results' : 'Recent settlement activity'}</h3>
      <p className="muted">Finalized USDC settlements from the indexed sources</p></div></div>
    {!data?.items.length ? <p className="table-empty">{data ? 'No matching settlements in this view.' : 'Settlement activity is unavailable.'}</p> :
      <div className="explorer-table-scroll" tabIndex={0} role="region" aria-label="Settlement activity">
        <table className="explorer-table"><thead><tr><th>Transaction</th><th>Network</th><th>Payer</th><th>Receiver</th><th>USDC</th><th>Evidence</th><th>Settlement time</th></tr></thead>
          <tbody>{data.items.map(row=><tr key={row.id}>
            <td><a className="text-link tx-ref" title={row.tx_ref} href={row.network==='base' ? `https://basescan.org/tx/${row.tx_ref}` : `https://explorer.solana.com/tx/${row.tx_ref}`}>{shortened(row.tx_ref)} <ArrowUpRight size={12} /></a></td>
            <td><span className={`network-tag ${row.network}`}>{networks[row.network]}</span></td>
            <td><Link href={`/explorer/wallet/${row.network}/${row.payer}`} title={row.payer}>{shortened(row.payer)}</Link></td>
            <td><Link href={`/explorer/wallet/${row.network}/${row.receiver}`} title={row.receiver}>{shortened(row.receiver)}</Link></td>
            <td>{usdc(row.amount_atomic)}</td><td>{proofLabels[row.evidence] ?? row.evidence}</td>
            <td><time dateTime={row.settled_at}>{new Date(row.settled_at).toISOString().slice(0,16).replace('T',' ')} UTC</time></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {data?.next_cursor && <div className="table-pagination"><Link className={buttonVariants({variant:'outline'})}
      href={path+'?'+filterParams({...filters,cursor:data.next_cursor})}>Older settlements <ChevronRight size={15} /></Link></div>}
  </Card>;
}

export function HealthCards({sources}:{sources:SourceHealth[]|null}) {
  if (!sources?.length) return <Card className="content-card"><h2>Ingestion status unavailable</h2><p>No source checkpoints could be read.</p></Card>;
  const date = (value:string|null) => value ? new Date(value).toISOString().replace('T',' ').slice(0,16)+' UTC' : 'Unavailable';
  return <div className="feature-grid health-grid">{sources.map(source=><Card className="content-card" key={source.source}>
    <Server size={20} /><h2>{source.source}</h2>
    <p><Globe size={14} /> {networks[source.network]} · {source.state}</p>
    <dl><div><dt>Coverage starts</dt><dd>{date(source.coverage_from)}</dd></div>
      <div><dt>Scanned through</dt><dd>{date(source.covered_through)}</dd></div>
      <div><dt>Last attempt</dt><dd>{date(source.last_attempt)}</dd></div>
      <div><dt>Last successful run</dt><dd>{date(source.last_success)}</dd></div></dl>
    {source.last_error && <p className="notice error">{source.last_error}</p>}
  </Card>)}</div>;
}
