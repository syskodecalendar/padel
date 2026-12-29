import React, { useMemo } from 'react';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 6);

type HeatCell = { dayOfWeek: number; hour: number; count: number };

export const UtilizationHeatmap: React.FC<{ rows?: HeatCell[] }> = ({ rows = [] }) => {
  const { grid, max } = useMemo(() => {
    const map = new Map<string, number>();
    let maxCount = 0;
    for (const r of rows) {
      const key = `${r.dayOfWeek}-${r.hour}`;
      map.set(key, r.count);
      if (r.count > maxCount) maxCount = r.count;
    }
    return { grid: map, max: maxCount || 1 };
  }, [rows]);

  if (!rows.length) {
    return <p className="text-sm text-slate-500 py-6 text-center">No booking activity in this period.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `3.5rem repeat(${HOURS.length}, minmax(1.75rem, 1fr))` }}>
          <div />
          {HOURS.map((h) => (
            <div key={h} className="text-[10px] text-slate-400 text-center font-medium pb-1">
              {h}
            </div>
          ))}
          {DAY_LABELS.map((label, dayIdx) => (
            <React.Fragment key={label}>
              <div className="text-[10px] text-slate-500 font-medium flex items-center pr-2">{label}</div>
              {HOURS.map((hour) => {
                const count = grid.get(`${dayIdx}-${hour}`) ?? 0;
                const intensity = count / max;
                return (
                  <div
                    key={`${dayIdx}-${hour}`}
                    title={`${label} ${hour}:00 — ${count} booking${count === 1 ? '' : 's'}`}
                    className="aspect-square rounded-sm border border-slate-100"
                    style={{
                      backgroundColor:
                        count === 0
                          ? '#f8fafc'
                          : `rgba(16, 42, 67, ${0.15 + intensity * 0.85})`
                    }}
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
