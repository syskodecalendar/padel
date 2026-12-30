const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";
const AUTH_PORTAL = "admin";

function apiHeaders(extra?: HeadersInit): HeadersInit {
  return { "content-type": "application/json", ...(extra ?? {}), "X-Auth-Portal": AUTH_PORTAL };
}
export const getFileContentUrl = (fileId: string) => `${API_BASE}/files/${encodeURIComponent(fileId)}/content`;
export const growthCardImageUrl = (userId: string) => new URL(`${API_BASE}/admin/v1/loyalty/accounts/${encodeURIComponent(userId)}/card.svg`, window.location.origin).href;

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => ({}));
  }
  return response.text().catch(() => "");
}

async function request(path: string, options: RequestInit = {}) {
  const { headers: requestHeaders, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...rest,
    headers: apiHeaders(requestHeaders ?? {})
  });

  if (response.status === 401 && path !== "/auth/refresh") {
    const refreshed = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: apiHeaders()
    });
    if (refreshed.ok) return request(path, options);
  }

  if (!response.ok) {
    const payload = await readResponseBody(response);
    const fromBody =
      typeof payload === "object" && payload && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : null;
    const message =
      fromBody ??
      (response.status === 413
        ? "Upload is too large for the server. Use a smaller image, or raise client_max_body_size on the API reverse proxy (15m)."
        : `API error (${response.status})`);
    throw new ApiError(message, response.status);
  }
  return readResponseBody(response);
}

/** Real persisted growth APIs; responses keep their documented {data,meta} shape. */
export async function growthRequest<T>(path: string, method = 'GET', body?: unknown, key?: string): Promise<T> {
  return await request(`/admin/v1${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(key ? { headers: { 'X-Idempotency-Key': key } } : {}),
  }) as T;
}

export const adminAuthApi = {
  login(email: string, password: string) {
    return request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  },
  forgotPassword(email: string) {
    return request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
  },
  logout() {
    return request("/auth/logout", { method: "POST" });
  },
  me() {
    return request("/auth/me");
  },
  updateMe(payload: unknown) {
    return request("/auth/me", { method: "PATCH", body: JSON.stringify(payload) });
  },
  changePassword(payload: unknown) {
    return request("/auth/change-password", { method: "POST", body: JSON.stringify(payload) });
  },
  logoutAll() {
    return request("/auth/logout-all", { method: "POST" });
  }
};

export const adminApi = {
  getBootstrap: (include?: string) =>
    request(`/admin/bootstrap${include ? `?include=${encodeURIComponent(include)}` : ''}`),
  getCourts: () => request("/courts"),
  createCourt: (payload: unknown) => request("/courts", { method: "POST", body: JSON.stringify(payload) }),
  saveCourtFull: (payload: unknown, courtId?: string) =>
    courtId
      ? request(`/courts/${courtId}/full`, { method: "PUT", body: JSON.stringify(payload) })
      : request("/courts/full", { method: "POST", body: JSON.stringify(payload) }),
  updateCourt: (id: string, payload: unknown) => request(`/courts/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCourt: (id: string) => request(`/courts/${id}`, { method: "DELETE" }),
  getCourtSlots: (courtId: string) => request(`/courts/${courtId}/slots`),
  createCourtSlot: (courtId: string, payload: unknown) =>
    request(`/courts/${courtId}/slots`, { method: "POST", body: JSON.stringify(payload) }),
  updateCourtSlot: (courtId: string, slotId: string, payload: unknown) =>
    request(`/courts/${courtId}/slots/${slotId}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCourtSlot: (courtId: string, slotId: string) =>
    request(`/courts/${courtId}/slots/${slotId}`, { method: "DELETE" }),
  getCourtPricing: (courtId: string) => request(`/courts/${courtId}/pricing`),
  putCourtPricing: (courtId: string, payload: unknown) =>
    request(`/courts/${courtId}/pricing`, { method: "PUT", body: JSON.stringify(payload) }),
  getCourtSlotTemplates: (courtId: string) => request(`/courts/${courtId}/slot-templates`),
  createCourtSlotTemplate: (courtId: string, payload: unknown) =>
    request(`/courts/${courtId}/slot-templates`, { method: "POST", body: JSON.stringify(payload) }),
  deleteCourtSlotTemplate: (courtId: string, templateId: string) =>
    request(`/courts/${courtId}/slot-templates/${templateId}`, { method: "DELETE" }),
  syncCourtSchedule: (courtId: string, payload: unknown) =>
    request(`/courts/${courtId}/schedule`, { method: "PUT", body: JSON.stringify(payload) }),
  getBookings: () => request("/bookings"),
  patchBooking: (id: string, payload: unknown) =>
    request(`/bookings/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  createBooking: (payload: {
      courtId: string;
      startTime: string;
      durationMinutes: number;
      playerName?: string;
      playerEmail?: string;
      memberId?: string | null;
      guestVerified?: boolean;
      notes?: string;
      addonItems?: { equipmentId: string; quantity: number; fulfillmentType?: "RENT" | "SALE" }[];
      paymentMethod?: "ONLINE" | "CASH_ON_ARRIVAL";
      adminDiscountPercent?: number;
      privacyCurtainsRequested?: boolean;
    }) => request("/bookings", { method: "POST", body: JSON.stringify(payload) }),
  quoteBooking: (payload: {
      courtId: string;
      startTime?: string;
      durationMinutes?: number;
      addonItems?: { equipmentId: string; quantity: number; fulfillmentType?: "RENT" | "SALE" }[];
      offerId?: string;
      adminDiscountPercent?: number;
      excludeBookingId?: string;
    }) => request("/bookings/quote", { method: "POST", body: JSON.stringify(payload) }),
  cancelBooking: (id: string, reason?: string) =>
    request(`/bookings/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }),
  getPayments: () => request("/payments"),
  getPaymentLogs: (id: string) => request(`/payments/${id}/logs`),
  patchPaymentStatus: (id: string, status: string, options?: { reason?: string }) =>
    request(`/payments/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...(options?.reason ? { reason: options.reason } : {}) })
    }),
  getMembers: () => request("/members"),
  createMember: (payload: unknown) => request("/members", { method: "POST", body: JSON.stringify(payload) }),
  updateMember: (id: string, payload: unknown) => request(`/members/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteMember: (id: string) => request(`/members/${id}`, { method: "DELETE" }),
  getCoaches: () => request("/coaches"),
  createCoach: (payload: unknown) => request("/coaches", { method: "POST", body: JSON.stringify(payload) }),
  updateCoach: (id: string, payload: unknown) => request(`/coaches/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCoach: (id: string) => request(`/coaches/${id}`, { method: "DELETE" }),
  getEquipment: () => request("/equipment"),
  createEquipment: (payload: unknown) => request("/equipment", { method: "POST", body: JSON.stringify(payload) }),
  updateEquipment: (id: string, payload: unknown) => request(`/equipment/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteEquipment: (id: string) => request(`/equipment/${id}`, { method: "DELETE" }),
  getNotifications: () => request("/notifications"),
  markNotificationRead: (id: string) => request(`/notifications/${id}/read`, { method: "PATCH" }) as Promise<{ notification?: unknown; unreadCount?: number }>,
  markAllNotificationsRead: () => request("/notifications/read-all", { method: "PATCH" }) as Promise<{ updated?: number; unreadCount?: number }>,
  getScheduleBlocks: (date: string) => request(`/schedule/blocks?date=${encodeURIComponent(date)}`),
  createScheduleBlock: (payload: {
    courtId: string;
    blockDate: string;
    reason?: string;
    slotTemplateId?: string;
  }) => request("/schedule/blocks", { method: "POST", body: JSON.stringify(payload) }),
  releaseScheduleBlock: (id: string) => request(`/schedule/blocks/${id}/release`, { method: "POST" }),
  getSettings: () => request("/settings"),
  updateSettings: (payload: unknown) => request("/settings", { method: "PUT", body: JSON.stringify(payload) }),
  getPaymentCapabilities: () =>
    request("/settings/payment-capabilities") as Promise<{
      providers: Array<{
        id: string;
        label: string;
        credentialsConfigured: boolean;
        clubEnabled: boolean;
      }>;
    }>,
  getOffers: () => request("/offers"),
  createOffer: (payload: unknown) => request("/offers", { method: "POST", body: JSON.stringify(payload) }),
  updateOffer: (id: string, payload: unknown) =>
    request(`/offers/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteOffer: (id: string) => request(`/offers/${id}`, { method: "DELETE" }),
  getPartnerEnquiries: () => request("/partner-enquiries"),
  getPartnerEnquiry: (id: string) =>
    request(`/partner-enquiries/${encodeURIComponent(id)}`),
  patchPartnerEnquiry: (id: string, payload: unknown) =>
    request(`/partner-enquiries/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) }),
  getAdmins: () => request("/admin-management/admins"),
  createAdmin: (payload: unknown) => request("/admin-management/admins", { method: "POST", body: JSON.stringify(payload) }),
  updateAdmin: (id: string, payload: unknown) =>
    request(`/admin-management/admins/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deactivateAdmin: (id: string) => request(`/admin-management/admins/${id}`, { method: "DELETE" }),
  getReportDashboard: (query?: URLSearchParams) =>
    request(`/reports/dashboard${query?.toString() ? `?${query}` : ""}`),
  getReportBookings: (query?: URLSearchParams) =>
    request(`/reports/bookings${query?.toString() ? `?${query}` : ""}`),
  getReportRevenue: (query?: URLSearchParams) =>
    request(`/reports/revenue${query?.toString() ? `?${query}` : ""}`),
  getReportPayments: (query?: URLSearchParams) =>
    request(`/reports/payments${query?.toString() ? `?${query}` : ""}`),
  getReportUtilization: (query?: URLSearchParams) =>
    request(`/reports/utilization${query?.toString() ? `?${query}` : ""}`),
  getReportCustomers: (query?: URLSearchParams) =>
    request(`/reports/customers${query?.toString() ? `?${query}` : ""}`),
  getReportOperations: (query?: URLSearchParams) =>
    request(`/reports/operations${query?.toString() ? `?${query}` : ""}`),
  getReportOffers: (query?: URLSearchParams) =>
    request(`/reports/offers${query?.toString() ? `?${query}` : ""}`),
  getReportAudit: (query?: URLSearchParams) =>
    request(`/reports/audit${query?.toString() ? `?${query}` : ""}`),
  async downloadReportExport(path: string, params: URLSearchParams, filename: string) {
    const q = params.toString();
    const response = await fetch(`${API_BASE}${path}${q ? `?${q}` : ""}`, {
      credentials: "include",
      headers: { "X-Auth-Portal": AUTH_PORTAL }
    });
    if (!response.ok) {
      throw new ApiError(`Export failed (${response.status})`, response.status);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  },
  getReportExportUrl: () => `${API_BASE}/reports/export`,
  uploadFile: (payload: {
    filename: string;
    mimeType: string;
    base64Data: string;
    ownerType: string;
    ownerId: string;
    purpose?: string;
    visibility?: string;
  }) => request("/files/upload", { method: "POST", body: JSON.stringify(payload) }),
  getFileMeta: (id: string) => request(`/files/${id}`),
  getFileContentUrl,
  getAboutFacilitiesAdmin: () => request("/about-facilities/admin"),
  createAboutFacility: (payload: {
    title: string;
    description: string;
    isPublished?: boolean;
    image?: { filename: string; mimeType: string; base64Data: string };
  }) => request("/about-facilities", { method: "POST", body: JSON.stringify(payload) }),
  updateAboutFacility: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      imageFileId?: string | null;
      isPublished?: boolean;
      sortOrder?: number;
      image?: { filename: string; mimeType: string; base64Data: string };
    }
  ) => request(`/about-facilities/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteAboutFacility: (id: string) => request(`/about-facilities/${id}`, { method: "DELETE" }),
  reorderAboutFacilities: (orderedIds: string[]) =>
    request("/about-facilities/reorder", { method: "PUT", body: JSON.stringify({ orderedIds }) })
};
