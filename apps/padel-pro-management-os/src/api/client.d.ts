export function formatApiError(error: unknown): string;

export type BookingWindowOptionsParams = {
  date: string;
  startTime?: string;
  durationMinutes?: number;
};

export const bookingApi: {
  getCourts(): Promise<unknown[]>;
  getAvailability(date: string): Promise<unknown[]>;
  getDayFill(params: { from: string; days?: number }): Promise<{
    from: string;
    days: number;
    metrics: Array<{ date: string; totalSlots: number; bookedSlots: number; fillPercent: number }>;
  }>;
  getWindowOptions(params: BookingWindowOptionsParams): Promise<Record<string, unknown>>;
  getBookableEquipment(): Promise<Array<{
    id: string;
    code?: string | null;
    name: string;
    sessionRateMinor: string;
    salePackPriceMinor?: string;
    salePackSize?: number;
    rentEnabled?: boolean;
    saleEnabled?: boolean;
    currencyCode: string;
    quantityAvailable: number;
    imageFileId?: string | null;
  }>>;
  quoteBooking(payload: Record<string, unknown>): Promise<{
    currencyCode: string;
    subtotalMinor: string;
    addonMinor: string;
    discountMinor: string;
    totalMinor: string;
    totalAmount: number;
    addonLines?: Array<{
      equipmentId: string;
      name: string;
      quantity: number;
      unitRateMinor: string;
      lineTotalMinor: string;
      availableQuantity: number;
      fulfillmentType?: string;
      packSize?: number;
    }>;
  }>;
  createBooking(payload: Record<string, unknown>, headers?: Record<string, string>): Promise<unknown>;
  listBookings(): Promise<unknown[]>;
  getBooking(id: string): Promise<unknown>;
  abandonCheckout(payload: Record<string, unknown>): Promise<unknown>;
  cancelBooking(id: string, reason?: string): Promise<unknown>;
  releaseUnpaidBooking(id: string): Promise<unknown>;
  getOfferHints(payload: {
    slots?: Array<{ id: string; startTimeIso: string }>;
    courtIds?: string[];
  }): Promise<{ slotsWithOffers: string[]; courtsWithOffers: string[] }>;
};
