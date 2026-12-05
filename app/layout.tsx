import type { Metadata } from 'next';
import { Workspace } from '@/components/workspace';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'AgentStreet | Agent Economy Intelligence', template: '%s | AgentStreet' },
  description: 'Economic intelligence and commerce infrastructure for autonomous AI agents.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Workspace>{children}</Workspace></body></html>;
}
