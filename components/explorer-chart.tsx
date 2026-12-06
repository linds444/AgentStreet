'use client';

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Report } from '@/lib/explorer/data';

export function ExplorerChart({ series, hourly }: { series:Report['series']; hourly:boolean }) {
  const points = new Map<string,{ stamp:number; base?:number; solana?:number }>();
  for (const entry of series) {
    const point = points.get(entry.period) ?? { stamp:Date.parse(entry.period) };
    point[entry.network] = Number(entry.volume_atomic) / 1_000_000;
    points.set(entry.period,point);
  }
  const format = (stamp:number) => new Intl.DateTimeFormat('en-US',hourly
    ? {hour:'2-digit', minute:'2-digit',timeZone:'UTC'}
    : {month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(stamp));

  return <div className="explorer-chart" aria-label="Verified USDC volume by UTC period">
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={[...points.values()]} margin={{top:12,right:18,bottom:1,left:0}}>
        <CartesianGrid stroke="#303638" vertical={false} />
        <XAxis type="number" dataKey="stamp" scale="time" domain={['dataMin','dataMax']} tickFormatter={format} stroke="#8c989c" tickLine={false} minTickGap={26} />
        <YAxis stroke="#8c989c" tickLine={false} width={70} tickFormatter={v=>new Intl.NumberFormat('en-US',{notation:'compact'}).format(v)} />
        <Tooltip labelFormatter={value=>format(Number(value)) + ' UTC'} contentStyle={{background:'#141719',borderColor:'#363e3e',borderRadius:7}} />
        <Area type="linear" dataKey="base" name="Base" stroke="#b5f584" fill="#b5f584" fillOpacity={.18} dot={{ r:2 }} />
        <Area type="linear" dataKey="solana" name="Solana" stroke="#a79cf4" fill="#a79cf4" fillOpacity={.16} dot={{ r:2 }} />
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}
