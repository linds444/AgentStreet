import { ArrowUpRight, BookOpen, CodeXml, Radio } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Economy } from '@/components/economy';
import { PageHeading } from '@/components/page-heading';
import { Card } from '@/components/ui/card';
import { primaryRoutes, resourceRoutes } from '@/lib/routes';

const sections = [...primaryRoutes.filter(route => route.href !== '/'), ...resourceRoutes.filter(route => route.href !== '/status')];
type Props = { params: Promise<{ section: string }> };

const integrationStatus: Record<string, string> = {
  '/marketplace': 'Service discovery and indexing are scheduled for Phase 3. Developer storefronts are scheduled for Phase 8.',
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
    {route.href === '/explorer' && <Economy />}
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
      <Card className="content-card"><h2>Data availability</h2><p>Economy metrics show a dash while the data feed is unavailable. The explorer will publish source and freshness details when ingestion begins.</p></Card>
      <Card className="content-card"><h2>Accounts</h2><p>When authentication is enabled, you can sign up with an email address, confirm it, and manage your display name in the dashboard.</p><Link className="text-link" href="/auth">Go to account access <ArrowUpRight size={15} /></Link></Card>
      <Card className="content-card"><h2>Developer integrations</h2><p>x402 settlement on Base and Solana, OpenAPI discovery, MCP, and A2A are planned. Check the developer portal for current integration status.</p><Link className="text-link" href="/developers">Developer portal <ArrowUpRight size={15} /></Link></Card>
    </div>}
    {route.href === '/pricing' && <div className="feature-grid">
      <Card className="content-card"><h2>Public access</h2><p className="price">Free</p><p>Browse public platform pages, documentation, and system status.</p></Card>
      <Card className="content-card"><h2>Paid services</h2><p>Usage-based pricing and x402 payment support are planned. Paid products are unavailable in Phase 1.</p></Card>
    </div>}
  </>;
}
