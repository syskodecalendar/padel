import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellRing, Check, Trash2, BookOpen, CreditCard, Settings, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../api/client';
import { applyMarkAllReadResponse, applyMarkReadResponse } from '../../utils/notificationState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { notificationCategoryColor } from '../../utils/statusColors';
import { getRelativeTime } from '../../utils/formatters';
import type { NotificationCategory } from '../../types';
import { BookingNotificationCard } from '../../components/notifications/BookingNotificationCard';
import { PushPrototypeModal } from '../../components/notifications/PushPrototypeModal';

type Tab = 'All' | 'Unread' | 'Booking' | 'Payment' | 'System';

const categoryIcon: Record<NotificationCategory, React.ReactNode> = {
  Booking: <BookOpen className="w-4 h-4" />,
  Payment: <CreditCard className="w-4 h-4" />,
  System: <Settings className="w-4 h-4" />,
  Member: <Users className="w-4 h-4" />,
};

export const NotificationsPage: React.FC = () => {
  const { t } = useTranslation(['notifications', 'common', 'nav']);

  const { notifications, setNotifications, refreshNotifications } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<Tab>('All');
  const [showPushPrototype, setShowPushPrototype] = useState(false);

  const tabs: Tab[] = ['All', 'Unread', 'Booking', 'Payment', 'System'];

  const filtered = useMemo(() => {
    return notifications.filter(n => {
      if (activeTab === 'Unread') return !n.isRead;
      if (activeTab === 'Booking') return n.category === 'Booking';
      if (activeTab === 'Payment') return n.category === 'Payment';
      if (activeTab === 'System') return n.category === 'System' || n.category === 'Member';
      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [notifications, activeTab]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const markRead = async (id: string) => {
    try {
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === id ? { ...n, isRead: true } : n))
      );
      const result = await adminApi.markNotificationRead(id);
      setNotifications((prev) => applyMarkReadResponse(prev, id, result));
    } catch (error: unknown) {
      await refreshNotifications();
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update notification', message });
    }
  };

  const markAllRead = async () => {
    try {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await adminApi.markAllNotificationsRead();
      showToast({ type: 'success', title: 'All notifications marked as read' });
    } catch (error: unknown) {
      await refreshNotifications();
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast({ type: 'error', title: 'Unable to update notifications', message });
    }
  };

  const clearRead = async () => {
    await markAllRead();
    showToast({ type: 'info', title: 'Read notifications are synced with backend state' });
  };

  return (
    <div className="space-y-5">
      {showPushPrototype && <PushPrototypeModal onClose={() => setShowPushPrototype(false)} />}
      <PageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread notifications` : 'All caught up'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" icon={<BellRing className="w-4 h-4" />} onClick={() => setShowPushPrototype(true)}>
              Push prototype
            </Button>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" icon={<Check className="w-4 h-4" />} onClick={markAllRead}>
                Mark all read
              </Button>
            )}
            <Button variant="ghost" size="sm" icon={<Trash2 className="w-4 h-4" />} onClick={clearRead}>
              Clear read
            </Button>
          </div>
        }
      />

      <div className="flex w-full max-w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex sm:w-fit">
        {tabs.map(tab => {
          const count = tab === 'Unread' ? unreadCount : tab === 'Booking' ? notifications.filter(n => n.category === 'Booking').length : tab === 'Payment' ? notifications.filter(n => n.category === 'Payment').length : tab === 'System' ? notifications.filter(n => n.category === 'System' || n.category === 'Member').length : notifications.length;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex min-w-[calc(50%-0.25rem)] flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-150 sm:min-w-0 sm:flex-none sm:px-4 sm:py-2 sm:text-sm ${activeTab === tab ? 'bg-white text-navy-900 shadow-card' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {tab}
              {count > 0 && (
                <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === tab ? 'bg-navy-100 text-navy-700' : 'bg-slate-200 text-slate-500'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No notifications"
          description="You're all caught up. New notifications will appear here."
          icon={<Bell className="w-6 h-6 text-slate-400" />}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((n) => {
            if (n.bookingDetails) {
              return (
                <BookingNotificationCard
                  key={n.notificationId}
                  details={n.bookingDetails}
                  isRead={n.isRead}
                  createdAt={getRelativeTime(n.createdAt)}
                  onViewBooking={() => {
                    void markRead(n.notificationId);
                    navigate('/bookings');
                  }}
                  onMarkRead={() => { void markRead(n.notificationId); }}
                />
              );
            }

            return (
              <div
                key={n.notificationId}
                className={`bg-white rounded-xl border p-4 transition-all duration-150 hover:shadow-card ${n.isRead ? 'border-slate-100' : 'border-gold-200 bg-gold-50/30'}`}
              >
                <div className="flex items-start gap-4">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${notificationCategoryColor[n.category]}`}>
                    {categoryIcon[n.category]}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          {!n.isRead && <div className="w-2 h-2 bg-gold-500 rounded-full flex-shrink-0" />}
                          <p className={`text-sm font-semibold ${n.isRead ? 'text-slate-700' : 'text-navy-900'}`}>
                            {n.title}
                          </p>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${notificationCategoryColor[n.category]}`}>
                            {n.category}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500 whitespace-pre-line">{n.message}</p>
                      </div>
                      <span className="text-xs text-slate-400 flex-shrink-0 whitespace-nowrap">{getRelativeTime(n.createdAt)}</span>
                    </div>

                    {(n.actionLabel || !n.isRead) && (
                      <div className="flex items-center gap-3 mt-2">
                        {n.actionLabel && n.actionRoute && (
                          <button
                            type="button"
                            onClick={async () => { await markRead(n.notificationId); navigate(n.actionRoute!); }}
                            className="text-xs font-medium text-navy-700 hover:text-navy-900 transition-colors"
                          >
                            {n.actionLabel} →
                          </button>
                        )}
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => { void markRead(n.notificationId); }}
                            className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            Mark as read
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
