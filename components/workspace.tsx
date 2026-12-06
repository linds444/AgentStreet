'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Activity, ArrowRight, ArrowUpRight, ChevronRight, Menu, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { primaryRoutes, resourceRoutes, searchableRoutes } from '@/lib/routes';
import { buttonVariants } from './ui/button';

function Brand({ onClick }: { onClick?: () => void }) {
  return <Link href="/" className="brand" onClick={onClick}>
    <span className="brand-icon"><Activity size={23} strokeWidth={2.5} /></span>
    <span>Agent<span className="brand-accent">Street</span><small>INTELLIGENCE TERMINAL</small></span>
  </Link>;
}

function Navigation({ close }: { close?: () => void }) {
  const pathname = usePathname();
  return <>
    <Brand onClick={close} />
    <nav className="navigation" aria-label="Main navigation">
      {[{ name: 'Platform', routes: primaryRoutes }, { name: 'Resources', routes: resourceRoutes }].map(group => (
        <div className="nav-group" key={group.name}>
          <p>{group.name}</p>
          {group.routes.map(({ href, title, icon: Icon }) => <Link key={href} href={href}
            aria-current={pathname === href ? 'page' : undefined} onClick={close}>
            <Icon size={16} />{title}
          </Link>)}
        </div>
      ))}
    </nav>
    <Link href="/status" className="sidebar-status" onClick={close}>
      <span className="status-light" />Foundation release<ArrowUpRight size={13} />
    </Link>
  </>;
}

export function Workspace({ children }: { children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const pathname = usePathname();
  const title = searchableRoutes.find(route => route.href === pathname)?.title ??
    (pathname.startsWith('/marketplace/') ? 'API Marketplace' : pathname.startsWith('/explorer/') ? 'Economy Explorer' :
      pathname === '/admin' ? 'Administration' : 'Account');
  const term = query.trim().toLowerCase();
  const results = searchableRoutes.filter(route => `${route.title} ${route.description}`.toLowerCase().includes(term));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(open => !open);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function toggleSearch(open: boolean) {
    setSearchOpen(open);
    if (!open) setQuery('');
  }

  return <div className="workspace">
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className="sidebar"><Navigation /></aside>
    <div className="workspace-body">
      <header className="topbar">
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Trigger asChild><button className="mobile-menu icon-button" aria-label="Open navigation"><Menu size={22} /></button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dialog-overlay" />
            <Dialog.Content className="mobile-drawer">
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              <Dialog.Description className="sr-only">Explore AgentStreet pages.</Dialog.Description>
              <Dialog.Close asChild><button className="drawer-close icon-button" aria-label="Close navigation"><X size={19} /></button></Dialog.Close>
              <Navigation close={() => setMobileOpen(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={13} /><strong>{title}</strong></div>
        <div className="header-actions">
          <Dialog.Root open={searchOpen} onOpenChange={toggleSearch}>
            <Dialog.Trigger asChild>
              <button className="search-trigger" aria-label="Search AgentStreet"><Search size={16} /><span>Search anything...</span><kbd>Ctrl K</kbd></button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="dialog-overlay" />
              <Dialog.Content className="search-dialog">
                <Dialog.Title className="sr-only">Search AgentStreet</Dialog.Title>
                <Dialog.Description className="sr-only">Search platform pages and resources.</Dialog.Description>
                <div className="search-field"><Search size={20} /><input aria-label="Search pages" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search pages and resources…" />
                  <Dialog.Close asChild><button className="icon-button" aria-label="Close search"><X size={18} /></button></Dialog.Close>
                </div>
                <div className="search-results">
                  {results.length === 0 && <p className="muted">No matching pages.</p>}
                  {results.map(({ href, title, icon: Icon }) => <Link key={href} href={href} onClick={() => toggleSearch(false)}><Icon size={17} />{title}<ArrowRight size={14} /></Link>)}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <Link className={buttonVariants({ variant: 'outline' })} href="/dashboard">Dashboard</Link>
          <Link className={buttonVariants()} href="/auth">Sign in <ArrowUpRight size={14} /></Link>
        </div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
