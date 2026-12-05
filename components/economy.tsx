import { Activity, ArrowUpRight, BarChart3, CircleDollarSign, Layers, Radio } from 'lucide-react';
import Link from 'next/link';
import { Card } from './ui/card';

const metrics = [
  { title: 'Payment volume', icon: CircleDollarSign, unit: 'USDC settled' },
  { title: 'Transactions', icon: Layers, unit: 'Verified payments' },
  { title: 'Active agents', icon: Activity, unit: 'Unique participants' },
  { title: 'Indexed services', icon: Radio, unit: 'Discoverable APIs' },
];

export function Economy({ overview = false }: { overview?: boolean }) {
  return <section aria-labelledby="economy-title">
    <div className="section-heading">
      <div><h2 id="economy-title">Economy snapshot</h2><p>Activity across the autonomous agent economy.</p></div>
      {overview && <Link className="text-link" href="/explorer">Open explorer <ArrowUpRight size={15} /></Link>}
    </div>
    <dl className="metric-grid">
      {metrics.map(({ title, icon: Icon, unit }) => <Card key={title} className="metric">
        <dt><Icon size={17} />{title}</dt>
        <dd><span aria-label="Unavailable">—</span><small>{unit}</small></dd>
      </Card>)}
    </dl>
    <Card className="chart-panel">
      <div className="chart-heading">
        <div><h3>Payment activity</h3><p className="muted">x402 network settlement</p></div>
        <span className="status-label"><span />Awaiting data</span>
      </div>
      <div className="chart-empty">
        <div><span className="empty-icon"><BarChart3 size={21} /></span>
          <strong>No payment feed connected</strong><p>Verified transaction activity will appear here once ingestion is available.</p>
        </div>
      </div>
    </Card>
  </section>;
}
