import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/client';
import { mapApiNotification, type ApiRow } from '../context/appDataMappers';
import { adminQueryKeys } from './adminQueryKeys';

export function useNotificationsQuery(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.notifications(),
    queryFn: async () => {
      const rows = await adminApi.getNotifications();
      return Array.isArray(rows) ? (rows as ApiRow[]).map(mapApiNotification) : [];
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true
  });
}
