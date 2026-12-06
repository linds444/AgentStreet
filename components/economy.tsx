import { Activity, ArrowUpRight, BarChart3, CircleDollarSign, Layers, Radio } from 'lucide-react';
import Link from 'next/link';
import { Card } from './ui/card';
import { getReport, usdc } from '@/lib/explorer/data';
import { filterSchema } from '@/lib/explorer/params';

const metrics = [
  { title: 'Payment volume', icon: CircleDollarSign, unit: 'USDC settled' },
  { title: 'Transactions', icon: Layers, unit: 'Verified payments' },
  { title: 'Active agents', icon: Activity, unit: 'Unique participants' },
  { title: 'Indexed services', icon: Radio, unit: 'Discoverable APIs' },
];

export async function Economy({ overview = false }: { overview?: boolean }) {
  const report = await getReport(filterSchema.parse({}));
  const totals = report?.totals;
  const hasSettlements = Boolean(totals?.payments);
  const values = hasSettlements && totals ? [usdc(totals.volume_atomic), totals.transactions.toLocaleString()] : [];
  return <section aria-labelledby="economy-title">
    <div className="section-heading">
      <div><h2 id="economy-title">Economy snapshot</h2><p>Activity across the autonomous agent economy.</p></div>
      {overview && <Link className="text-link" href="/explorer">Open explorer <ArrowUpRight size={15} /></Link>}
    </div>
    <dl className="metric-grid">
      {metrics.map(({ title, icon: Icon, unit }, index) => <Card key={title} className="metric">
        <dt><Icon size={17} />{title}</dt>
        <dd><span aria-label={values[index] ? undefined : "Unavailable"}>{values[index] ?? "—"}</span><small>{unit}</small></dd>
      </Card>)}
    </dl>
    <Card className="chart-panel">
      <div className="chart-heading">
        <div><h3>Payment activity</h3><p className="muted">x402 network settlement</p></div>
        <span className="status-label"><span />{hasSettlements ? "Indexed activity" : "Awaiting data"}</span>
      </div>
      <div className="chart-empty">
        <div><span className="empty-icon"><BarChart3 size={21} /></span>
          <strong>{hasSettlements ? 'Verified settlement activity is available' : report ? 'No verified payments in the 24-hour view' : 'No payment feed connected'}</strong>
          <p><Link className="text-link" href="/explorer">View time ranges and network activity <ArrowUpRight size={14} /></Link></p>
        </div>
      </div>
    </Card>
  </section>;
}
