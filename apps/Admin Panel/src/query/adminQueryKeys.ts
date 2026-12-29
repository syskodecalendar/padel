export const adminQueryKeys = {
  bootstrap: (include?: string) => ['admin', 'bootstrap', include ?? ''] as const,
  notifications: () => ['admin', 'notifications'] as const,
  bookings: () => ['admin', 'bookings'] as const,
  payments: () => ['admin', 'payments'] as const,
  reportDashboard: (filterHash: string) => ['admin', 'reports', 'dashboard', filterHash] as const
};
