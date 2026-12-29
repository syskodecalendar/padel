import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/client';
import { mapApiPayments, type ApiRow } from '../context/appDataMappers';
import { adminQueryKeys } from './adminQueryKeys';

export function usePaymentsQuery(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.payments(),
    queryFn: async () => {
      const rows = await adminApi.getPayments();
      return Array.isArray(rows) ? mapApiPayments(rows as ApiRow[]) : [];
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true
  });
}
