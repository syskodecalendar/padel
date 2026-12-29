import React from 'react';

export type KpiStripItem = {
  title: string;
  value: string | number;
  subtitle?: string;
  onClick?: () => void;
};

type Props = {
  items: KpiStripItem[];
  className?: string;
};

export const KpiStrip: React.FC<Props> = ({ items, className = '' }) => (
  <div
    className={`grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4 ${className}`}
    role="list"
  >
    {items.map((item) => (
      <div
        key={item.title}
        role="listitem"
        onClick={item.onClick}
        className={`min-w-0 rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-card ${
          item.onClick ? 'cursor-pointer hover:shadow-card-hover transition-shadow' : ''
        }`}
      >
        <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 leading-tight mb-1 break-words">
          {item.title}
        </p>
        <p className="text-lg font-bold font-display text-navy-900 leading-none break-words">{item.value}</p>
        {item.subtitle ? (
          <p className="text-[10px] text-slate-400 mt-1 break-words">{item.subtitle}</p>
        ) : null}
      </div>
    ))}
  </div>
);
