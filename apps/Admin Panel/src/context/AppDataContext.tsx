import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import type {
  Booking,
  Court,
  CourtSlot,
  Payment,
  Member,
  Coach,
  Equipment,
  Notification,
  ClubSettings,
  PartnerEnquiry,
  Offer
} from '../types';
import { adminApi } from '../api/client';
import { useQueryClient } from '@tanstack/react-query';
import { adminQueryKeys } from '../query/adminQueryKeys';
import { useNotificationsQuery } from '../query/useNotificationsQuery';
import { useNotificationSound } from '../hooks/useNotificationSound';
import { useAuth } from './AuthContext';
import {
  ApiRow,
  EMPTY_SETTINGS,
  enrichMembersWithBookingStats,
  mapApiBookings,
  mapApiCoaches,
  mapApiCourtRow,
  mapApiEquipment,
  mapApiMembers,
  mapApiNotification,
  mapApiOffers,
  mapApiPayments,
  mapApiSettings,
  mapCourtPricingMapFromBootstrapCourts,
  mapCourtSlotsFromBootstrapCourts,
  mapPartnerEnquiries,
  type CourtPricingSnapshot
} from './appDataMappers';

interface AppDataContextType {
  bookings: Booking[];
  setBookings: React.Dispatch<React.SetStateAction<Booking[]>>;
  courts: Court[];
  setCourts: React.Dispatch<React.SetStateAction<Court[]>>;
  courtSlots: CourtSlot[];
  setCourtSlots: React.Dispatch<React.SetStateAction<CourtSlot[]>>;
  courtPricingByCourtId: Record<string, CourtPricingSnapshot>;
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  members: Member[];
  setMembers: React.Dispatch<React.SetStateAction<Member[]>>;
  coaches: Coach[];
  setCoaches: React.Dispatch<React.SetStateAction<Coach[]>>;
  equipment: Equipment[];
  setEquipment: React.Dispatch<React.SetStateAction<Equipment[]>>;
  notifications: Notification[];
  setNotifications: React.Dispatch<React.SetStateAction<Notification[]>>;
  settings: ClubSettings;
  setSettings: React.Dispatch<React.SetStateAction<ClubSettings>>;
  unreadCount: number;
  partnerEnquiries: PartnerEnquiry[];
  setPartnerEnquiries: React.Dispatch<React.SetStateAction<PartnerEnquiry[]>>;
  offers: Offer[];
  setOffers: React.Dispatch<React.SetStateAction<Offer[]>>;
  isHydrating: boolean;
  lastError: string | null;
  refreshData: () => Promise<void>;
  refreshBookings: () => Promise<void>;
  refreshPayments: () => Promise<void>;
  applyBookingsFromServer: (mapped: Booking[]) => void;
  applyPaymentsFromServer: (mapped: Payment[]) => void;
  refreshMembers: () => Promise<void>;
  refreshCoaches: () => Promise<void>;
  refreshEquipment: () => Promise<void>;
  refreshOffers: () => Promise<void>;
  refreshPartnerEnquiries: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshCourtsAndSlots: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  ensureCourtSlotsLoaded: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextType | null>(null);

export const useAppData = (): AppDataContextType => {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
};

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const notificationsQuery = useNotificationsQuery(isAuthenticated);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [courtSlots, setCourtSlots] = useState<CourtSlot[]>([]);
  const [courtPricingByCourtId, setCourtPricingByCourtId] = useState<Record<string, CourtPricingSnapshot>>({});
  const [payments, setPayments] = useState<Payment[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [settings, setSettings] = useState<ClubSettings>(EMPTY_SETTINGS);
  const [partnerEnquiries, setPartnerEnquiries] = useState<PartnerEnquiry[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [isHydrating, setIsHydrating] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const courtSlotsLoadedRef = useRef(false);
  const bookingsRef = useRef<Booking[]>([]);

  useEffect(() => {
    bookingsRef.current = bookings;
  }, [bookings]);

  useEffect(() => {
    if (notificationsQuery.data) {
      setNotifications(notificationsQuery.data);
    }
  }, [notificationsQuery.data]);

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
    }
  }, [isAuthenticated]);

  useNotificationSound(
    notifications,
    isAuthenticated && (notificationsQuery.isFetched || notificationsQuery.isSuccess)
  );

  const applyBootstrapPayload = useCallback((payload: ApiRow, includeSlots: boolean) => {
    if (Array.isArray(payload.courts)) {
      const apiCourts = payload.courts as ApiRow[];
      setCourts(apiCourts.map(mapApiCourtRow));
      if (includeSlots) {
        setCourtSlots(mapCourtSlotsFromBootstrapCourts(apiCourts));
        setCourtPricingByCourtId(mapCourtPricingMapFromBootstrapCourts(apiCourts));
        courtSlotsLoadedRef.current = true;
      }
    }
    if (Array.isArray(payload.bookings)) {
      const mappedBookings = mapApiBookings(payload.bookings as ApiRow[]);
      setBookings(mappedBookings);
      bookingsRef.current = mappedBookings;
    }
    if (Array.isArray(payload.members)) {
      const mappedMembers = mapApiMembers(payload.members as ApiRow[]);
      setMembers(enrichMembersWithBookingStats(mappedMembers, bookingsRef.current));
    }
    if (Array.isArray(payload.payments)) setPayments(mapApiPayments(payload.payments as ApiRow[]));
    if (Array.isArray(payload.coaches)) setCoaches(mapApiCoaches(payload.coaches as ApiRow[]));
    if (Array.isArray(payload.equipment)) setEquipment(mapApiEquipment(payload.equipment as ApiRow[]));
    if (Array.isArray(payload.notifications)) {
      setNotifications((payload.notifications as ApiRow[]).map(mapApiNotification));
    }
    if (payload.settings) setSettings((prev) => mapApiSettings(payload.settings as ApiRow, prev));
    if (Array.isArray(payload.offers)) setOffers(mapApiOffers(payload.offers as ApiRow[]));
    if (Array.isArray(payload.partnerEnquiries)) {
      setPartnerEnquiries(mapPartnerEnquiries(payload.partnerEnquiries as ApiRow[]));
    }
  }, []);

  const refreshCourtsAndSlots = useCallback(async () => {
    try {
      const payload = await adminApi.getBootstrap('slots');
      if (!payload || typeof payload !== 'object' || !Array.isArray((payload as ApiRow).courts)) return;
      const apiCourts = (payload as ApiRow).courts as ApiRow[];
      setCourts(apiCourts.map(mapApiCourtRow));
      setCourtSlots(mapCourtSlotsFromBootstrapCourts(apiCourts));
      setCourtPricingByCourtId(mapCourtPricingMapFromBootstrapCourts(apiCourts));
      courtSlotsLoadedRef.current = true;
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.bootstrap('slots') });
    } catch {
      /* keep existing courts/slots on failure */
    }
  }, [queryClient]);

  const ensureCourtSlotsLoaded = useCallback(async () => {
    if (courtSlotsLoadedRef.current) return;
    await refreshCourtsAndSlots();
  }, [refreshCourtsAndSlots]);

  const refreshNotifications = useCallback(async () => {
    try {
      const rows = await adminApi.getNotifications();
      if (Array.isArray(rows)) {
        setNotifications((rows as ApiRow[]).map(mapApiNotification));
      }
    } catch {
      /* keep existing notifications on poll failure */
    }
  }, []);

  const applyBookingsFromServer = useCallback((mapped: Booking[]) => {
    setBookings(mapped);
    bookingsRef.current = mapped;
    setMembers((prev) => enrichMembersWithBookingStats(prev, mapped));
  }, []);

  const applyPaymentsFromServer = useCallback((mapped: Payment[]) => {
    setPayments(mapped);
  }, []);

  const refreshBookings = useCallback(async () => {
    const rows = await adminApi.getBookings();
    if (!Array.isArray(rows)) return;
    const mapped = mapApiBookings(rows as ApiRow[]);
    applyBookingsFromServer(mapped);
    void queryClient.invalidateQueries({ queryKey: adminQueryKeys.bookings() });
  }, [applyBookingsFromServer, queryClient]);

  const refreshPayments = useCallback(async () => {
    const rows = await adminApi.getPayments();
    if (!Array.isArray(rows)) return;
    applyPaymentsFromServer(mapApiPayments(rows as ApiRow[]));
    void queryClient.invalidateQueries({ queryKey: adminQueryKeys.payments() });
  }, [applyPaymentsFromServer, queryClient]);

  const refreshMembers = useCallback(async () => {
    const rows = await adminApi.getMembers();
    if (!Array.isArray(rows)) return;
    const mapped = mapApiMembers(rows as ApiRow[]);
    setMembers(enrichMembersWithBookingStats(mapped, bookingsRef.current));
  }, []);

  const refreshCoaches = useCallback(async () => {
    const rows = await adminApi.getCoaches();
    if (Array.isArray(rows)) setCoaches(mapApiCoaches(rows as ApiRow[]));
  }, []);

  const refreshEquipment = useCallback(async () => {
    const rows = await adminApi.getEquipment();
    if (Array.isArray(rows)) setEquipment(mapApiEquipment(rows as ApiRow[]));
  }, []);

  const refreshOffers = useCallback(async () => {
    const rows = await adminApi.getOffers();
    if (Array.isArray(rows)) setOffers(mapApiOffers(rows as ApiRow[]));
  }, []);

  const refreshPartnerEnquiries = useCallback(async () => {
    const rows = await adminApi.getPartnerEnquiries();
    if (Array.isArray(rows)) setPartnerEnquiries(mapPartnerEnquiries(rows as ApiRow[]));
  }, []);

  const refreshSettings = useCallback(async () => {
    const row = await adminApi.getSettings();
    if (row) setSettings((prev) => mapApiSettings(row as ApiRow, prev));
  }, []);

  const refreshDataLegacy = useCallback(async () => {
    const [courtsRes, bookingsRes, paymentsRes, membersRes, coachesRes, equipmentRes, notificationsRes, settingsRes, offersRes, partnerEnquiriesRes] =
      await Promise.allSettled([
        adminApi.getCourts(),
        adminApi.getBookings(),
        adminApi.getPayments(),
        adminApi.getMembers(),
        adminApi.getCoaches(),
        adminApi.getEquipment(),
        adminApi.getNotifications(),
        adminApi.getSettings(),
        adminApi.getOffers(),
        adminApi.getPartnerEnquiries()
      ]);

    const failedDomains: string[] = [];
    if (courtsRes.status === 'fulfilled' && Array.isArray(courtsRes.value)) {
      setCourts((courtsRes.value as ApiRow[]).map(mapApiCourtRow));
    } else {
      setCourts([]);
      failedDomains.push('courts');
    }
    if (bookingsRes.status === 'fulfilled' && Array.isArray(bookingsRes.value)) {
      const mapped = mapApiBookings(bookingsRes.value as ApiRow[]);
      setBookings(mapped);
      bookingsRef.current = mapped;
    } else failedDomains.push('bookings');
    if (membersRes.status === 'fulfilled' && Array.isArray(membersRes.value)) {
      const mappedMembers = mapApiMembers(membersRes.value as ApiRow[]);
      const bookingList = bookingsRes.status === 'fulfilled' && Array.isArray(bookingsRes.value)
        ? mapApiBookings(bookingsRes.value as ApiRow[])
        : bookingsRef.current;
      setMembers(enrichMembersWithBookingStats(mappedMembers, bookingList));
    } else failedDomains.push('members');
    if (paymentsRes.status === 'fulfilled' && Array.isArray(paymentsRes.value)) {
      setPayments(mapApiPayments(paymentsRes.value as ApiRow[]));
    } else {
      setPayments([]);
      failedDomains.push('payments');
    }
    if (coachesRes.status === 'fulfilled' && Array.isArray(coachesRes.value)) {
      setCoaches(mapApiCoaches(coachesRes.value as ApiRow[]));
    } else {
      setCoaches([]);
      failedDomains.push('coaches');
    }
    if (equipmentRes.status === 'fulfilled' && Array.isArray(equipmentRes.value)) {
      setEquipment(mapApiEquipment(equipmentRes.value as ApiRow[]));
    } else {
      setEquipment([]);
      failedDomains.push('equipment');
    }
    if (notificationsRes.status === 'fulfilled' && Array.isArray(notificationsRes.value)) {
      setNotifications((notificationsRes.value as ApiRow[]).map(mapApiNotification));
    } else {
      setNotifications([]);
      failedDomains.push('notifications');
    }
    if (settingsRes.status === 'fulfilled' && settingsRes.value) {
      setSettings((prev) => mapApiSettings(settingsRes.value as ApiRow, prev));
    } else {
      setSettings(EMPTY_SETTINGS);
      failedDomains.push('settings');
    }
    if (offersRes.status === 'fulfilled' && Array.isArray(offersRes.value)) {
      setOffers(mapApiOffers(offersRes.value as ApiRow[]));
    } else {
      setOffers([]);
      failedDomains.push('offers');
    }
    if (partnerEnquiriesRes.status === 'fulfilled' && Array.isArray(partnerEnquiriesRes.value)) {
      setPartnerEnquiries(mapPartnerEnquiries(partnerEnquiriesRes.value as ApiRow[]));
    } else {
      setPartnerEnquiries([]);
      failedDomains.push('partnerEnquiries');
    }
    if (failedDomains.length > 0) setLastError(`Failed to load: ${failedDomains.join(', ')}`);
  }, []);

  const refreshData = useCallback(async () => {
    setIsHydrating(true);
    setLastError(null);
    courtSlotsLoadedRef.current = false;
    try {
      const payload = await adminApi.getBootstrap();
      if (payload && typeof payload === 'object') {
        applyBootstrapPayload(payload as ApiRow, false);
      } else {
        await refreshDataLegacy();
      }
    } catch {
      await refreshDataLegacy();
    } finally {
      setIsHydrating(false);
    }
  }, [applyBootstrapPayload, refreshDataLegacy]);

  useEffect(() => {
    if (!isAuthenticated) {
      setBookings([]);
      setCourts([]);
      setCourtSlots([]);
      setCourtPricingByCourtId({});
      setPayments([]);
      setMembers([]);
      setCoaches([]);
      setEquipment([]);
      setNotifications([]);
      setSettings(EMPTY_SETTINGS);
      setPartnerEnquiries([]);
      setOffers([]);
      setLastError(null);
      setIsHydrating(false);
      courtSlotsLoadedRef.current = false;
      return;
    }
    refreshData().catch(() => undefined);
  }, [isAuthenticated, refreshData]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const value = useMemo(
    () => ({
      bookings,
      setBookings,
      courts,
      setCourts,
      courtSlots,
      setCourtSlots,
      courtPricingByCourtId,
      payments,
      setPayments,
      members,
      setMembers,
      coaches,
      setCoaches,
      equipment,
      setEquipment,
      notifications,
      setNotifications,
      settings,
      setSettings,
      unreadCount,
      partnerEnquiries,
      setPartnerEnquiries,
      offers,
      setOffers,
      isHydrating,
      lastError,
      refreshData,
      refreshBookings,
      refreshPayments,
      applyBookingsFromServer,
      applyPaymentsFromServer,
      refreshMembers,
      refreshCoaches,
      refreshEquipment,
      refreshOffers,
      refreshPartnerEnquiries,
      refreshSettings,
      refreshCourtsAndSlots,
      refreshNotifications,
      ensureCourtSlotsLoaded
    }),
    [
      bookings,
      courts,
      courtSlots,
      courtPricingByCourtId,
      payments,
      members,
      coaches,
      equipment,
      notifications,
      settings,
      unreadCount,
      partnerEnquiries,
      offers,
      isHydrating,
      lastError,
      refreshData,
      refreshBookings,
      refreshPayments,
      applyBookingsFromServer,
      applyPaymentsFromServer,
      refreshMembers,
      refreshCoaches,
      refreshEquipment,
      refreshOffers,
      refreshPartnerEnquiries,
      refreshSettings,
      refreshCourtsAndSlots,
      refreshNotifications,
      ensureCourtSlotsLoaded
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};
