import React from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

export type QuickLinkItem = {
  path: string;
  label: string;
  icon: LucideIcon;
};

type Props = {
  links: QuickLinkItem[];
  className?: string;
};

export const QuickLinksBar: React.FC<Props> = ({ links, className = '' }) => (
  <div className={`flex flex-wrap gap-2 ${className}`}>
    {links.map((item) => {
      const Icon = item.icon;
      return (
        <Link
          key={item.path}
          to={item.path}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 shadow-sm hover:border-navy-200 hover:bg-slate-50 transition-colors"
        >
          <Icon className="w-3.5 h-3.5 text-navy-600" aria-hidden />
          {item.label}
        </Link>
      );
    })}
  </div>
);
