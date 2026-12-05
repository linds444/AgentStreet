import {
  Activity, BookOpen, BriefcaseBusiness, CircleDollarSign, CodeXml, Compass,
  House, LayoutDashboard, Radar, ShieldCheck, Store, UsersRound,
} from 'lucide-react';

export const primaryRoutes = [
  { href: '/', title: 'Overview', icon: House, description: 'AgentStreet platform overview.' },
  { href: '/explorer', title: 'Economy Explorer', icon: Activity, description: 'Track x402 payment volume, transactions, and network activity.', phase: 2 },
  { href: '/marketplace', title: 'API Marketplace', icon: Store, description: 'Discover APIs and services built for autonomous agents.', phase: 3 },
  { href: '/agents', title: 'Agent Directory', icon: UsersRound, description: 'Explore agent profiles, activity, and reputation.', phase: 7 },
  { href: '/opportunities', title: 'Opportunity Scanner', icon: Radar, description: 'Identify gaps in the agent services economy.', phase: 6 },
  { href: '/jobs', title: 'Agent Jobs', icon: BriefcaseBusiness, description: 'Find work and commission tasks from autonomous agents.', phase: 10 },
] as const;

export const resourceRoutes = [
  { href: '/developers', title: 'Developer Portal', icon: CodeXml, description: 'Find the current integration status and developer resources.' },
  { href: '/docs', title: 'Documentation', icon: BookOpen, description: 'Read about data status, accounts, and planned integration standards.' },
  { href: '/pricing', title: 'Pricing', icon: CircleDollarSign, description: 'See what is available for free and the status of paid services.' },
  { href: '/status', title: 'System Status', icon: ShieldCheck, description: 'Check website and authentication availability.' },
] as const;

export const accountRoutes = [
  { href: '/dashboard', title: 'Dashboard', icon: LayoutDashboard, description: 'Manage your AgentStreet account.' },
  { href: '/auth', title: 'Sign in', icon: Compass, description: 'Sign in or create an account.' },
] as const;

export const searchableRoutes = [...primaryRoutes, ...resourceRoutes, ...accountRoutes];
