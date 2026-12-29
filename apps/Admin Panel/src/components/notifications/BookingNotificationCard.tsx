import type { BookingNotificationDetails } from '../../types';

type BookingNotificationCardProps = {
  details: BookingNotificationDetails;
  isRead: boolean;
  createdAt: string;
  onViewBooking: () => void;
  onMarkRead: () => void;
};

function formatPrice(amount: number, currencyCode: string) {
  const code = currencyCode || 'BHD';
  return `${amount.toFixed(3)} ${code}`;
}

export function BookingNotificationCard({
  details,
  isRead,
  createdAt,
  onViewBooking,
  onMarkRead,
}: BookingNotificationCardProps) {
  const title = details.kind === 'BOOKING_CANCELLED' ? 'Booking cancelled' : 'New booking received';

  return (
    <div className={`rounded-xl border bg-white p-4 transition-all duration-150 hover:shadow-card ${isRead ? 'border-slate-100' : 'border-gold-200 bg-gold-50/30'}`}>
      <div className="flex gap-4">
        <div className="h-20 w-28 flex-shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {details.courtImageUrl ? (
            <img src={details.courtImageUrl} alt={details.courtName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-wider text-slate-400">
              Court
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex items-center gap-2">
                {!isRead ? <div className="h-2 w-2 flex-shrink-0 rounded-full bg-gold-500" /> : null}
                <p className={`text-sm font-semibold ${isRead ? 'text-slate-700' : 'text-navy-900'}`}>{title}</p>
              </div>
              <p className="font-medium text-navy-900">{details.courtName}</p>
              <p className="mt-1 text-sm text-slate-600">{details.slotLabel}</p>
              <p className="text-sm text-slate-500">{details.bookerName}</p>
              <p className="mt-1 text-sm font-semibold text-navy-800">
                {formatPrice(details.priceAmount, details.currencyCode)}
              </p>
              {details.cancelReason ? (
                <p className="mt-1 text-xs text-slate-500">Reason: {details.cancelReason}</p>
              ) : null}
            </div>
            <span className="flex-shrink-0 whitespace-nowrap text-xs text-slate-400">{createdAt}</span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <button type="button" onClick={onViewBooking} className="text-xs font-medium text-navy-700 transition-colors hover:text-navy-900">
              View booking →
            </button>
            {!isRead ? (
              <button type="button" onClick={onMarkRead} className="text-xs text-slate-400 transition-colors hover:text-slate-600">
                Mark as read
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
