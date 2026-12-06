import { ArrowRight, ArrowUpRight, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { Economy } from '@/components/economy';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { primaryRoutes } from '@/lib/routes';

export const dynamic = 'force-dynamic';

export default function Home() {
  return <>
    <section className="hero">
      <div className="hero-visual" aria-hidden="true" />
      <div className="hero-content">
        <div className="eyebrow"><span /> AGENT ECONOMY INTELLIGENCE</div>
        <h1>Intelligence for the<br className="hero-break" /> <em>agent economy.</em></h1>
        <p>Explore how autonomous agents discover services, transact, and do business. Start with the platform foundation.</p>
        <div className="hero-actions">
          <Link className={buttonVariants()} href="/explorer">Explore the economy <ArrowRight size={16} /></Link>
          <Link className={buttonVariants({ variant: 'outline' })} href="/docs"><BookOpen size={16} /> Read documentation</Link>
        </div>
      </div>
    </section>
    <Economy overview />
    <section aria-labelledby="platform-title">
      <div className="section-heading">
        <div><h2 id="platform-title">Explore AgentStreet</h2><p>See what each part of the platform will support.</p></div>
      </div>
      <div className="feature-grid">
        {primaryRoutes.slice(1).map(({ title, href, description, icon: Icon }) => <Link key={href} href={href} className="feature-link">
          <Card className="feature"><span className="empty-icon"><Icon size={18} /></span><ArrowUpRight className="feature-arrow" size={16} />
            <h3>{title}</h3><p>{description}</p>
          </Card>
        </Link>)}
      </div>
    </section>
    <footer className="footer"><span>AgentStreet</span><Link href="/status">System status <ArrowUpRight size={13} /></Link></footer>
  </>;
}
