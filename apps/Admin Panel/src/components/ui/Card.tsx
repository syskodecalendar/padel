import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
  hover?: boolean;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = true,
  hover = false,
  onClick,
}) => (
  <div
    className={`bg-white border border-slate-100 rounded-xl shadow-card ${padding ? 'p-5' : ''} ${hover ? 'hover:shadow-card-hover transition-shadow duration-200 cursor-pointer' : ''} ${className}`}
    onClick={onClick}
  >
    {children}
  </div>
);

const Sparkline: React.FC<{ data: number[]; color: string; gradId: string }> = ({ data, color, gradId }) => {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const W = 200; const H = 44;
  const pts = data.map((v, i): [number, number] => [
    (i / (data.length - 1)) * W,
    H - ((v - min) / range) * (H - 6) - 3,
  ]);
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${W} ${H} L0 ${H} Z`;
  const filterId = `blur-${gradId}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden="true" style={{ opacity: 0.28 }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.55} />
          <stop offset="100%" stopColor={color} stopOpacity={0.05} />
        </linearGradient>
        <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>
      {/* blurred soft glow area */}
      <path d={area} fill={`url(#${gradId})`} filter={`url(#${filterId})`} />
      {/* crisp line on top, very faint */}
      <path d={line} stroke={color} strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />
    </svg>
  );
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  iconBg?: string;
  trend?: { value: number; label: string };
  subtitle?: string;
  sparkData?: number[];
  sparkColor?: string;
  /** Extra classes on the outer card (e.g. hover lift, ring) */
  className?: string;
  /** Thin bar at top: Tailwind classes, e.g. `h-1 bg-gradient-to-r from-emerald-500 to-teal-400` */
  accentBar?: string;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title, value, icon, iconBg = 'bg-slate-100',
  trend, subtitle, sparkData, sparkColor = '#10b981',
  className = '',
  accentBar,
  onClick,
}) => {
  const trendColor = !trend
    ? '#94a3b8'
    : trend.value > 0 ? '#10b981' : trend.value < 0 ? '#ef4444' : '#94a3b8';
  const trendArrow = !trend
    ? ''
    : trend.value > 0 ? '↗' : trend.value < 0 ? '↘' : '—';
  const gradId = `sg-${title.replace(/\W/g, '').toLowerCase().slice(0, 12)}`;

  return (
    <div
      className={`bg-white border border-slate-100 rounded-xl shadow-card flex flex-col overflow-hidden ${onClick ? 'cursor-pointer hover:shadow-card-hover transition-shadow duration-200' : ''} ${className}`}
      onClick={onClick}
    >
      {accentBar ? <div className={`w-full shrink-0 ${accentBar}`} aria-hidden /> : null}
      <div className="flex items-start gap-2 px-3 pt-4 pb-2 sm:gap-3 sm:px-5 sm:pt-5">
        <div className="min-w-0 flex-1">
          <p
            className="mb-2 text-[9px] font-extrabold uppercase leading-tight tracking-[0.1em] break-words sm:mb-2.5 sm:text-[10px] sm:leading-none sm:tracking-[0.13em]"
            style={{ color: sparkColor }}
          >
            {title}
          </p>
          <p className="text-lg font-bold font-display text-navy-900 leading-tight tracking-tight break-words sm:text-[26px] sm:leading-none">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1.5 text-[10px] leading-snug text-slate-400 break-words sm:text-[11px] sm:leading-none">
              {subtitle}
            </p>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-inner ring-1 ring-black/[0.04] sm:h-11 sm:w-11 ${iconBg}`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-auto relative">
        {sparkData && <Sparkline data={sparkData} color={sparkColor} gradId={gradId} />}
        {trend && (
          <div className={`flex items-center gap-1 ${sparkData ? 'absolute bottom-2.5 left-5' : 'px-5 pb-4 pt-1'}`}>
            <span className="text-[11px] font-bold" style={{ color: trendColor }}>
              {trendArrow} {trend.value > 0 ? '+' : ''}{trend.value}%
            </span>
            <span className="text-[11px] text-slate-400">{trend.label}</span>
          </div>
        )}
        {!sparkData && !trend && <div className="pb-4" />}
      </div>
    </div>
  );
};

interface StatCardCompactProps {
  title: string;
  value: string | number;
  subtitle?: string;
  onClick?: () => void;
  className?: string;
}

/** Dense metric tile without sparkline — for secondary KPI rows and KpiStrip-style grids */
export const StatCardCompact: React.FC<StatCardCompactProps> = ({
  title,
  value,
  subtitle,
  onClick,
  className = '',
}) => (
  <div
    className={`bg-white border border-slate-100 rounded-xl shadow-card px-3 py-2.5 ${
      onClick ? 'cursor-pointer hover:shadow-card-hover transition-shadow' : ''
    } ${className}`}
    onClick={onClick}
  >
    <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 leading-none mb-1">
      {title}
    </p>
    <p className="text-lg font-bold font-display text-navy-900 leading-none">{value}</p>
    {subtitle ? <p className="text-[10px] text-slate-400 mt-1 truncate">{subtitle}</p> : null}
  </div>
);
