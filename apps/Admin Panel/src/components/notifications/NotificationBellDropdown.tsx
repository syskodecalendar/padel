import { BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Notification } from '../../types';
import { getRelativeTime } from '../../utils/formatters';

const DROPDOWN_LIMIT = 8;

type NotificationBellDropdownProps = {
  notifications: Notification[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onViewAll: () => void;
  onViewBookings: () => void;
};

function formatPrice(amount: number, currencyCode: string) {
  return `${amount.toFixed(3)} ${currencyCode || 'BHD'}`;
}

function CompactBookingNotification({
  notification,
  onSelect,
}: {
  notification: Notification;
  onSelect: () => void;
}) {
  const { t } = useTranslation('notifications');
  const details = notification.bookingDetails!;
  const title = details.kind === 'BOOKING_CANCELLED' ? t('bookingCancelled') : t('newBooking');

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-start transition-colors hover:bg-slate-50 ${
        notification.isRead ? 'bg-white' : 'bg-gold-50/40'
      }`}
    >
      <div className="h-14 w-[4.5rem] flex-shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {details.courtImageUrl ? (
          <img src={details.courtImageUrl} alt={details.courtName} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[9px] uppercase tracking-wider text-slate-400">
            {t('courtFallback')}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {!notification.isRead ? <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gold-500" /> : null}
            <p className="truncate text-xs font-bold uppercase tracking-wide text-navy-900">{title}</p>
          </div>
          <span className="flex-shrink-0 text-[10px] text-slate-400">{getRelativeTime(notification.createdAt)}</span>
        </div>
        <p className="truncate text-sm font-semibold text-navy-900">{details.courtName}</p>
        <p className="truncate text-xs text-slate-600">{details.slotLabel}</p>
        <p className="truncate text-xs text-slate-500">{details.bookerName}</p>
        <p className="mt-0.5 text-xs font-semibold text-navy-800">
          {formatPrice(details.priceAmount, details.currencyCode)}
        </p>
      </div>
    </button>
  );
}

function CompactDefaultNotification({
  notification,
  onSelect,
}: {
  notification: Notification;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-start transition-colors hover:bg-slate-50 ${
        notification.isRead ? 'bg-white' : 'bg-gold-50/40'
      }`}
    >
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
        <BookOpen className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold text-navy-900">{notification.title}</p>
          <span className="flex-shrink-0 text-[10px] text-slate-400">{getRelativeTime(notification.createdAt)}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{notification.message}</p>
      </div>
    </button>
  );
}

export function NotificationBellDropdown({
  notifications,
  unreadCount,
  onMarkRead,
  onViewAll,
  onViewBookings,
}: NotificationBellDropdownProps) {
  const { t } = useTranslation('notifications');
  const recent = [...notifications]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, DROPDOWN_LIMIT);

  const handleSelect = (notification: Notification) => {
    if (!notification.isRead) {
      onMarkRead(notification.notificationId);
    }
    if (notification.bookingDetails || notification.actionRoute === '/bookings') {
      onViewBookings();
      return;
    }
    onViewAll();
  };

  return (
    <div className="fixed start-3 end-3 top-[4.75rem] z-50 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-modal sm:absolute sm:start-auto sm:end-0 sm:top-full sm:mt-1.5 sm:w-96">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-navy-900">{t('bellTitle')}</p>
          <p className="text-xs text-slate-500">
            {unreadCount > 0 ? t('unread', { count: unreadCount }) : t('caughtUp')}
          </p>
        </div>
      </div>

      {recent.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-slate-500">{t('bellEmpty')}</div>
      ) : (
        <div className="max-h-[min(24rem,70vh)] overflow-y-auto">
          {recent.map((notification) =>
            notification.bookingDetails ? (
              <CompactBookingNotification
                key={notification.notificationId}
                notification={notification}
                onSelect={() => handleSelect(notification)}
              />
            ) : (
              <CompactDefaultNotification
                key={notification.notificationId}
                notification={notification}
                onSelect={() => handleSelect(notification)}
              />
            )
          )}
        </div>
      )}

      <div className="border-t border-slate-100 p-2">
        <button
          type="button"
          onClick={onViewAll}
          className="w-full rounded-lg px-3 py-2 text-center text-xs font-semibold text-navy-700 transition-colors hover:bg-slate-50"
        >
          {t('viewAll')}
        </button>
      </div>
    </div>
  );
}
