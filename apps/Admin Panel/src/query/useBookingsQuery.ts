import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/client';
import { mapApiBookings, type ApiRow } from '../context/appDataMappers';
import { adminQueryKeys } from './adminQueryKeys';

export function useBookingsQuery(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.bookings(),
    queryFn: async () => {
      const rows = await adminApi.getBookings();
      return Array.isArray(rows) ? mapApiBookings(rows as ApiRow[]) : [];
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true
  });
}
