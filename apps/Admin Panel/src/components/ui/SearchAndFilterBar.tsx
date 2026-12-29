import React, { useState, useRef, useLayoutEffect } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';

interface FilterOption {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}

interface SearchAndFilterBarProps {
  searchValue: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  leadingContent?: React.ReactNode;
  filters?: FilterOption[];
  rightContent?: React.ReactNode;
}

/* ── Single filter dropdown ─────────────────────────────────────────────── */
const FilterDropdown: React.FC<FilterOption> = ({ label, options, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; minWidth: number }>({ top: 0, left: 0, minWidth: 160 });
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const active = options.find(o => o.value === value);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = triggerWrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setMenuPos({ top: r.bottom + 6, left: r.left, minWidth: Math.max(160, r.width) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerWrapRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  return (
    <div ref={triggerWrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-1.5 h-9 pl-3 pr-2.5 rounded-lg border text-xs font-semibold transition-all ${
          active
            ? 'bg-navy-900 text-white border-navy-900'
            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        <span>{active ? active.label : label}</span>
        {active ? (
          <span
            onClick={e => { e.stopPropagation(); onChange(''); }}
            className="ml-0.5 p-0.5 rounded-full hover:bg-white/20 transition-colors"
          >
            <X className="w-3 h-3" />
          </span>
        ) : (
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, minWidth: menuPos.minWidth }}
          className="z-[200] rounded-xl border border-slate-100 bg-white py-1 shadow-modal"
        >
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value === value ? '' : o.value); setOpen(false); }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                value === o.value
                  ? 'bg-navy-50 font-semibold text-navy-900'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="flex-1">{o.label}</span>
              {value === o.value && <Check className="h-3.5 w-3.5 flex-shrink-0 text-navy-700" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Main bar ───────────────────────────────────────────────────────────── */
export const SearchAndFilterBar: React.FC<SearchAndFilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  leadingContent,
  filters = [],
  rightContent,
}) => {
  const activeCount = filters.filter(f => f.value).length;

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2.5 md:flex-nowrap md:overflow-x-auto md:pb-0.5 md:[-ms-overflow-style:none] md:[scrollbar-width:thin] md:[&::-webkit-scrollbar]:h-1">
      {/* Search */}
      <div className="relative w-full min-w-0 md:min-w-[160px] md:max-w-md md:flex-1 md:shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={searchValue}
          onChange={e => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full h-9 pl-9 pr-9 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/70 transition-all"
        />
        {searchValue && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {leadingContent ? (
        <div className="w-full min-w-0 md:w-auto md:shrink-0">
          {leadingContent}
        </div>
      ) : null}

      {/* Divider */}
      {(leadingContent || filters.length > 0) && (
        <div className="hidden h-5 w-px shrink-0 bg-slate-200 md:block" />
      )}

      {/* Filter dropdowns */}
      {filters.length > 0 ? (
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:shrink-0">
          {filters.map(f => (
            <FilterDropdown
              key={f.key}
              label={f.label}
              options={f.options}
              value={f.value}
              onChange={f.onChange}
            />
          ))}

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => filters.forEach(f => f.onChange(''))}
              className="shrink-0 text-xs font-medium text-slate-400 underline underline-offset-2 transition-colors hover:text-slate-600"
            >
              Clear all
            </button>
          )}
        </div>
      ) : null}

      {rightContent ? (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:ml-auto md:w-auto md:flex-nowrap md:shrink-0">
          {rightContent}
        </div>
      ) : null}
    </div>
  );
};
