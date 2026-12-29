/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingApi, contentApi } from '../api/client';
import { useAuth } from './AuthContext.jsx';
import { marketingQueryKeys } from '../query/marketingQueryKeys.js';

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const { isLoggedIn } = useAuth();
  const queryClient = useQueryClient();

  const bookingHistoryQuery = useQuery({
    queryKey: marketingQueryKeys.bookingHistory(),
    queryFn: () => bookingApi.listBookings(),
    enabled: isLoggedIn,
    staleTime: 30_000
  });

  const facilitiesQuery = useQuery({
    queryKey: marketingQueryKeys.facilities(),
    queryFn: () => contentApi.getAboutFacilities(),
    staleTime: 30 * 60_000
  });

  const equipmentCatalogQuery = useQuery({
    queryKey: marketingQueryKeys.equipmentCatalog(),
    queryFn: () => bookingApi.getBookableEquipment(),
    staleTime: 5 * 60_000
  });

  const publicClubSettingsQuery = useQuery({
    queryKey: marketingQueryKeys.publicClubSettings(),
    queryFn: () => contentApi.getPublicClubSettings(),
    staleTime: 5 * 60_000
  });

  const bookingHistory = useMemo(
    () => (isLoggedIn && Array.isArray(bookingHistoryQuery.data) ? bookingHistoryQuery.data : []),
    [isLoggedIn, bookingHistoryQuery.data]
  );

  const facilities = useMemo(
    () => (Array.isArray(facilitiesQuery.data) ? facilitiesQuery.data : []),
    [facilitiesQuery.data]
  );

  const equipmentCatalog = useMemo(
    () => (Array.isArray(equipmentCatalogQuery.data) ? equipmentCatalogQuery.data : []),
    [equipmentCatalogQuery.data]
  );

  const bookingsOpen = useMemo(
    () => publicClubSettingsQuery.data?.bookingsOpen === true,
    [publicClubSettingsQuery.data]
  );

  const paymentOptions = useMemo(() => {
    const raw = publicClubSettingsQuery.data?.paymentOptions;
    return {
      CASH_ON_ARRIVAL: raw?.CASH_ON_ARRIVAL !== false,
      BENEFIT_GATEWAY: raw?.BENEFIT_GATEWAY !== false,
      BENEFIT_PAY: raw?.BENEFIT_PAY !== false,
      EAZY_GATEWAY: raw?.EAZY_GATEWAY !== false,
      APPLE_PAY: raw?.APPLE_PAY !== false
    };
  }, [publicClubSettingsQuery.data]);

  const fetchWindowOptions = useCallback(async ({ date, startTime, durationMinutes }) => {
    const cacheKey = JSON.stringify({ date, startTime: startTime ?? null, durationMinutes: durationMinutes ?? null });
    return queryClient.fetchQuery({
      queryKey: marketingQueryKeys.windowOptions(cacheKey),
      queryFn: () => bookingApi.getWindowOptions({ date, startTime, durationMinutes }),
      staleTime: 60_000
    });
  }, [queryClient]);

  const fetchDayFill = useCallback(async (from, days = 10) => {
    return queryClient.fetchQuery({
      queryKey: marketingQueryKeys.dayFill(from, days),
      queryFn: () => bookingApi.getDayFill({ from, days }),
      staleTime: 60_000
    });
  }, [queryClient]);

  const invalidateBookingHistory = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: marketingQueryKeys.bookingHistory() });
  }, [queryClient]);

  const invalidateAvailabilityCaches = useCallback(async () => {
    await Promise.all([
      queryClient.resetQueries({ queryKey: ['marketing', 'windowOptions'] }),
      queryClient.resetQueries({ queryKey: ['marketing', 'dayFill'] })
    ]);
  }, [queryClient]);

  const value = useMemo(
    () => ({
      bookingHistory,
      bookingHistoryLoading: bookingHistoryQuery.isLoading,
      facilities,
      facilitiesLoading: facilitiesQuery.isLoading,
      equipmentCatalog,
      equipmentCatalogLoading: equipmentCatalogQuery.isLoading,
      bookingsOpen,
      paymentOptions,
      publicClubSettingsLoading: publicClubSettingsQuery.isLoading,
      fetchWindowOptions,
      fetchDayFill,
      invalidateBookingHistory,
      invalidateAvailabilityCaches
    }),
    [
      bookingHistory,
      bookingHistoryQuery.isLoading,
      facilities,
      facilitiesQuery.isLoading,
      equipmentCatalog,
      equipmentCatalogQuery.isLoading,
      bookingsOpen,
      paymentOptions,
      publicClubSettingsQuery.isLoading,
      fetchWindowOptions,
      fetchDayFill,
      invalidateBookingHistory,
      invalidateAvailabilityCaches
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
