import React from 'react';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../../utils/formatters';
import type { BookingAddonLine } from '../../types';

interface BookingAddonDetailsProps {
  lines: BookingAddonLine[];
  className?: string;
}

export const BookingAddonDetails: React.FC<BookingAddonDetailsProps> = ({ lines, className = '' }) => {
  const { t } = useTranslation('bookings');
  if (!lines.length) return null;

  const subtotal = lines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0);

  return (
    <div className={className}>
      <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400 mb-2 flex items-center gap-1.5">
        <Package className="w-3.5 h-3.5" />
        {t('addonsTitle')}
      </p>
      <ul className="rounded-xl border border-slate-100 bg-slate-50 divide-y divide-slate-100">
        {lines.map((line, index) => (
          <li
            key={`${line.equipmentId ?? line.name}-${index}`}
            className="flex items-start justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy-800">{line.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {line.fulfillmentType === 'SALE'
                  ? `${t('saleQty', { quantity: line.quantity, size: line.packSize ?? 1 })}`
                  : `${t('rentQty', { quantity: line.quantity })}`}
                {line.unitRate != null && line.unitRate > 0
                  ? line.fulfillmentType === 'SALE'
                    ? ` · ${formatCurrency(line.unitRate)}/${t('pack')}`
                    : ` · ${formatCurrency(line.unitRate)}/${t('session')}`
                  : ''}
              </p>
            </div>
            {line.lineTotal != null && line.lineTotal > 0 && (
              <p className="text-sm font-bold text-navy-800 shrink-0">{formatCurrency(line.lineTotal)}</p>
            )}
          </li>
        ))}
      </ul>
      {subtotal > 0 && (
        <p className="text-xs text-slate-500 text-right mt-2">
          {t('addonsSubtotal')} <span className="font-semibold text-navy-700">{formatCurrency(subtotal)}</span>
        </p>
      )}
    </div>
  );
};
