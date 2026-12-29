import type { Notification } from '../types';
import { mapApiNotification, type ApiRow } from '../context/appDataMappers';

export function applyMarkReadResponse(
  notifications: Notification[],
  id: string,
  payload: { notification?: unknown }
): Notification[] {
  const row = payload.notification;
  if (row && typeof row === 'object') {
    const mapped = mapApiNotification(row as ApiRow);
    return notifications.map((n) => (n.notificationId === id ? mapped : n));
  }
  return notifications.map((n) => (n.notificationId === id ? { ...n, isRead: true } : n));
}

export function applyMarkAllReadResponse(notifications: Notification[]): Notification[] {
  return notifications.map((n) => ({ ...n, isRead: true }));
}
