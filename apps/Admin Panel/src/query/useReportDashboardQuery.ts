import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/client';
import { adminQueryKeys } from './adminQueryKeys';

export function useReportDashboardQuery(params: URLSearchParams, enabled = true) {
  const filterHash = params.toString();
  return useQuery({
    queryKey: adminQueryKeys.reportDashboard(filterHash),
    queryFn: () => adminApi.getReportDashboard(params),
    enabled,
    staleTime: 5 * 60_000
  });
}
