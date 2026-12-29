import { useEffect, useRef } from 'react';
import type { Notification } from '../types';
import { playNotificationSound, unlockNotificationAudio } from '../utils/playNotificationSound';

/**
 * Plays a chime when new notification IDs appear after the initial baseline.
 * `ready` should be true only after the first notifications fetch completes.
 */
export function useNotificationSound(notifications: Notification[], ready = false): void {
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const unlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (!ready) {
      seenIdsRef.current = null;
      return;
    }

    const ids = notifications.map((n) => n.notificationId);

    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(ids);
      return;
    }

    const prev = seenIdsRef.current;
    const hasNew = ids.some((id) => !prev.has(id));
    seenIdsRef.current = new Set(ids);

    if (hasNew) {
      playNotificationSound();
    }
  }, [notifications, ready]);
}
