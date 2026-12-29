import React from 'react';

type Props = {
  children: React.ReactNode;
  className?: string;
};

/** Sticky control bar for filters, presets, and actions (below ReportsSubNav). */
export const StickyToolbar: React.FC<Props> = ({ children, className = '' }) => (
  <div
    className={`sticky top-[2.75rem] z-[9] -mx-4 px-4 py-2.5 border-b border-slate-200/60 bg-[#f7f9fb]/95 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 ${className}`}
  >
    <div className="flex flex-wrap items-center gap-3 justify-between">{children}</div>
  </div>
);
