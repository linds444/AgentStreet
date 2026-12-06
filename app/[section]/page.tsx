import { ArrowUpRight, BookOpen, CodeXml, Radio } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { primaryRoutes, resourceRoutes } from '@/lib/routes';

const sections = [...primaryRoutes.filter(route => route.href !== '/' && route.href !== '/explorer' && route.href !== '/marketplace'), ...resourceRoutes.filter(route => route.href !== '/status')];
type Props = { params: Promise<{ section: string }> };

const integrationStatus: Record<string, string> = {
  '/agents': 'Agent registration, profiles, and reputation are scheduled for Phase 7.',
  '/opportunities': 'Service demand analysis and opportunity detection are scheduled for Phase 6.',
  '/jobs': 'Job listings, proposals, and paid task workflows are scheduled for Phase 10.',
};

export const dynamicParams = false;

export function generateStaticParams() {
  return sections.map(route => ({ section: route.href.slice(1) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  const route = sections.find(item => item.href === `/${section}`);
  return { title: route?.title, description: route?.description };
}

export default async function SectionPage({ params }: Props) {
  const { section } = await params;
  const route = sections.find(item => item.href === `/${section}`);
  if (!route) notFound();

  return <>
    <PageHeading title={route.title} description={route.description} icon={route.icon} />
    {integrationStatus[route.href] && <Card className="content-card">
      <span className="empty-icon"><Radio size={20} /></span>
      <h2>Planned integration</h2><p>{integrationStatus[route.href]}</p>
    </Card>}
    {route.href === '/developers' && <div className="feature-grid">
      <Card className="content-card"><CodeXml size={21} /><h2>Integration status</h2>
        <p>Public service APIs and x402 payments are planned. MCP, OpenAPI discovery, and A2A will be introduced as their integrations are implemented.</p>
      </Card>
      <Card className="content-card"><BookOpen size={21} /><h2>Platform documentation</h2>
        <p>Review the current data coverage and account features.</p><Link className="text-link" href="/docs">Read documentation <ArrowUpRight size={15} /></Link>
      </Card>
    </div>}
    {route.href === '/docs' && <div className="content-stack">
      <Card className="content-card" id="api-discovery"><h2>API discovery</h2>
        <p>Search <code>/api/v1/discovery</code> with <code>q</code>, <code>protocol</code>, <code>category</code>, <code>network</code>, <code>verified</code>, <code>price</code>, or <code>sort</code>. Follow <code>next_offset</code> for more results. Fetch <code>/api/v1/discovery/&lbrace;slug&rbrace;</code> for pricing, structural schemas, and registry provenance.</p>
        <p>Price quotes and call counts come from public registry metadata. Verified namespace means the official MCP registry accepted the publisher namespace. Endpoint behavior has not been tested.</p>
        <a className="text-link" href="/openapi-discovery.json">Discovery OpenAPI specification</a>
      </Card>
      <Card className="content-card" id="x402"><h2>x402 explorer</h2>
        <p>The explorer counts finalized USDC transfers with an x402 contract, program, or licensed source attestation. Coverage starts at the first checkpoint and varies by settlement path. Wallet counts track addresses by network. Solana channel payouts can represent multiple underlying payments.</p>
        <p><code>/api/v1/x402/stats</code>, <code>/api/v1/x402/transactions</code>, and <code>/api/v1/x402/health</code> expose the indexed data. Pass <code>period=24h</code>, <code>7d</code>, <code>30d</code>, or <code>history</code> and optionally <code>network=base</code> or <code>solana</code>. Transaction pages accept a full wallet address or transaction reference as <code>q</code> and return a <code>next_cursor</code> for pagination. <a className="text-link" href="/openapi-x402.json">OpenAPI specification</a></p>
        <Link className="text-link" href="/explorer/health">Source coverage <ArrowUpRight size={15} /></Link>
      </Card>
      <Card className="content-card"><h2>Data availability</h2><p>Economy metrics show a dash when no indexed coverage is available. See the ingestion health page for covered periods and recent runs.</p></Card>
      <Card className="content-card"><h2>Accounts</h2><p>When authentication is enabled, you can sign up with an email address, confirm it, and manage your display name in the dashboard.</p><Link className="text-link" href="/auth">Go to account access <ArrowUpRight size={15} /></Link></Card>
      <Card className="content-card"><h2>Developer integrations</h2><p>x402 settlement on Base and Solana, OpenAPI discovery, MCP, and A2A are planned. Check the developer portal for current integration status.</p><Link className="text-link" href="/developers">Developer portal <ArrowUpRight size={15} /></Link></Card>
    </div>}
    {route.href === '/pricing' && <div className="feature-grid">
      <Card className="content-card"><h2>Public access</h2><p className="price">Free</p><p>Browse public platform pages, documentation, and system status.</p></Card>
      <Card className="content-card"><h2>Paid services</h2><p>Usage-based pricing and x402 payment support are planned. Paid products are unavailable in Phase 1.</p></Card>
    </div>}
  </>;
}
