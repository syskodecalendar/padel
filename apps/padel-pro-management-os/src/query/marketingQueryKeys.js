export const marketingQueryKeys = {
  bookingHistory: () => ['marketing', 'bookingHistory'],
  facilities: () => ['marketing', 'aboutFacilities'],
  equipmentCatalog: () => ['marketing', 'equipmentCatalog'],
  publicClubSettings: () => ['marketing', 'publicClubSettings'],
  windowOptions: (params) => ['marketing', 'windowOptions', params],
  dayFill: (from, days) => ['marketing', 'dayFill', from, days]
};
