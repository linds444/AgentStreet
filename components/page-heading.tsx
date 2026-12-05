import type { LucideIcon } from 'lucide-react';

export function PageHeading({ title, description, icon: Icon }: { title: string; description: string; icon: LucideIcon }) {
  return <div className="page-heading">
    <span className="empty-icon"><Icon size={23} /></span>
    <h1>{title}</h1><p>{description}</p>
  </div>;
}
