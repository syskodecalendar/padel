function parseIsoDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatClubClockFromDate(date) {
  if (!date) return "—";
  const hours24 = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const meridiem = hours24 >= 12 ? "PM" : "AM";
  let hour12 = hours24 % 12;
  if (hour12 === 0) hour12 = 12;
  return `${hour12}:${minutes} ${meridiem}`;
}

export function formatSlotLabelFromBooking(booking) {
  const start = parseIsoDate(booking?.startTime);
  const end = parseIsoDate(booking?.endTime);
  if (!start || !end) return "—";
  return `${formatClubClockFromDate(start)} – ${formatClubClockFromDate(end)}`;
}
