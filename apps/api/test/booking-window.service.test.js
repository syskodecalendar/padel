import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateCourts,
  aggregateDurations,
  aggregateStartTimes,
  buildCourtSegmentMap,
  buildEndTimeIso,
  buildStartTimeIso,
  countDaySlotFill,
  courtsAvailableAtSlot,
  courtSupportsDuration,
  resolveSlotTimezone,
  templateEndMinutes
} from "../src/services/bookingWindowService.js";

const dateStr = "2026-05-15";

function template(courtId, start, end, id = `${courtId}-${start}`) {
  return {
    id,
    courtId,
    startLocalTime: start,
    endLocalTime: end,
    isActive: true,
    isBlockedDefault: false,
    priceMinor: 4500n,
    currencyCode: "BHD"
  };
}

function court(id, name) {
  return {
    id,
    name,
    surface: "Indoor",
    isIndoor: true,
    isActive: true,
    basePrice: 45,
    basePriceMinor: 4500n,
    currencyCode: "BHD",
    pricingMode: "HOURLY_LEGACY",
    rules: {}
  };
}

function legacyWindow(courtRow, segmentsByStart) {
  return {
    court: courtRow,
    rateBands: [],
    allowedDurations: [60, 90, 120, 150, 180],
    segmentsByStart
  };
}

function formatEnd(start) {
  const [h, m] = start.split(":").map(Number);
  let mins = h * 60 + m + 30;
  if (mins >= 24 * 60) return "00:00";
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

function formatMins(totalMins) {
  return `${String(Math.floor(totalMins / 60)).padStart(2, "0")}:${String(totalMins % 60).padStart(2, "0")}`;
}

test("resolveSlotTimezone maps empty and UTC to Asia/Bahrain", () => {
  assert.equal(resolveSlotTimezone(undefined), "Asia/Bahrain");
  assert.equal(resolveSlotTimezone(""), "Asia/Bahrain");
  assert.equal(resolveSlotTimezone("UTC"), "Asia/Bahrain");
  assert.equal(resolveSlotTimezone("Asia/Kolkata"), "Asia/Kolkata");
  assert.equal(resolveSlotTimezone("Asia/Bahrain"), "Asia/Bahrain");
});

test("buildCourtSegmentMap marks booked segments unavailable", () => {
  const templates = [
    template("c1", "06:00", "06:30", "t1"),
    template("c1", "06:30", "07:00", "t2")
  ];
  const segments = buildCourtSegmentMap({
    dateStr,
    templates,
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: [{
      courtId: "c1",
      startTime: new Date(buildStartTimeIso(dateStr, "06:00")),
      endTime: new Date(buildStartTimeIso(dateStr, "06:30"))
    }]
  });
  assert.equal(segments.get("06:00").available, false);
  assert.equal(segments.get("06:30").available, true);
});

test("aggregateStartTimes dedupes on-the-hour starts across courts", () => {
  const courtA = court("c1", "A");
  const courtB = court("c2", "B");
  const segmentsA = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "06:00", "06:30"),
      template("c1", "06:30", "07:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const segmentsB = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c2", "06:00", "06:30"),
      template("c2", "06:30", "07:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const starts = aggregateStartTimes(
    dateStr,
    [legacyWindow(courtA, segmentsA), legacyWindow(courtB, segmentsB)],
    null
  );
  assert.equal(starts.length, 1);
  assert.equal(starts[0].localTime, "06:00");
  assert.equal(starts[0].courtsAvailableCount, 2);
});

test("aggregateStartTimes includes half-hour template starts", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [template("c1", "06:30", "07:00")],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const starts = aggregateStartTimes(
    dateStr,
    [legacyWindow(court("c1", "A"), segments)],
    null
  );
  assert.equal(starts.length, 0);
});

test("aggregateStartTimes omits past and in-progress starts for today in club timezone", () => {
  const timezone = "Asia/Bahrain";
  const dateStr = new Date().toLocaleDateString("en-CA", { timeZone: timezone });
  const nowMins = (() => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return hour * 60 + minute;
  })();
  const pastMins = Math.max(0, nowMins - 60);
  const futureMins = Math.min(nowMins + 180, 23 * 60 + 30);
  if (pastMins >= futureMins) return;
  const pastTime = formatMins(pastMins);
  const futureTime = formatMins(futureMins);

  const templates = [
    template("c1", pastTime, formatEnd(pastTime)),
    template("c1", formatMins(pastMins + 30), formatEnd(formatMins(pastMins + 30))),
    template("c1", futureTime, formatEnd(futureTime)),
    template("c1", formatMins(futureMins + 30), formatEnd(formatMins(futureMins + 30)))
  ];
  const segments = buildCourtSegmentMap({
    dateStr,
    templates,
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const starts = aggregateStartTimes(dateStr, [legacyWindow(court("c1", "A"), segments)], {
    timezone,
    leadMinutes: 0,
    leadTimeCutoff: null
  });
  assert.equal(starts.some((s) => s.localTime === pastTime), false);
  assert.equal(starts.some((s) => s.localTime === futureTime), true);
});

test("aggregateStartTimes includes half-hour starts when a full duration is available", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "06:30", "07:00"),
      template("c1", "07:00", "07:30")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const starts = aggregateStartTimes(
    dateStr,
    [legacyWindow(court("c1", "A"), segments)],
    null
  );
  assert.equal(starts.length, 1);
  assert.equal(starts[0].localTime, "06:30");
});

test("aggregateDurations returns stepped durations up to max span", () => {
  const templates = [
    template("c1", "06:00", "06:30"),
    template("c1", "06:30", "07:00"),
    template("c1", "07:00", "07:30"),
    template("c1", "07:30", "08:00")
  ];
  const segments = buildCourtSegmentMap({
    dateStr,
    templates,
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const { durations, maxDurationMinutes } = aggregateDurations(
    [legacyWindow(court("c1", "A"), segments)],
    "06:00"
  );
  assert.deepEqual(durations.map((row) => row.minutes), [60, 90, 120]);
  assert.equal(maxDurationMinutes, 120);
  assert.equal(courtSupportsDuration(segments, "06:00", 150), false);
});

test("countDaySlotFill uses booked template segments over total segments", () => {
  const templates = [
    template("c1", "06:00", "06:30"),
    template("c1", "06:30", "07:00")
  ];
  const segments = buildCourtSegmentMap({
    dateStr,
    templates,
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: [{
      courtId: "c1",
      startTime: new Date(buildStartTimeIso(dateStr, "06:00")),
      endTime: new Date(buildStartTimeIso(dateStr, "06:30"))
    }]
  });
  const counts = countDaySlotFill([{ segmentsByStart: segments }]);
  assert.equal(counts.totalSlots, 2);
  assert.equal(counts.bookedSlots, 1);
  assert.equal(counts.fillPercent, 50);
});

test("courtsAvailableAtSlot returns courts with an available minimum-duration span", () => {
  const courtA = court("c1", "A");
  const courtB = court("c2", "B");
  const segmentsA = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "08:00", "08:30"),
      template("c1", "08:30", "09:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const segmentsB = buildCourtSegmentMap({
    dateStr,
    templates: [template("c2", "08:00", "08:30")],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const courtWindows = [
    legacyWindow(courtA, segmentsA),
    legacyWindow(courtB, segmentsB)
  ];
  assert.deepEqual(courtsAvailableAtSlot(courtWindows, "08:00"), ["c1"]);
});

test("aggregateStartTimes localTime is used as offer-hint slot id", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "08:00", "08:30"),
      template("c1", "08:30", "09:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const starts = aggregateStartTimes(
    dateStr,
    [legacyWindow(court("c1", "A"), segments)],
    null
  );
  const slotsPayload = starts
    .filter((slot) => slot.startTimeIso)
    .map((slot) => ({ id: slot.localTime, startTimeIso: slot.startTimeIso }));
  assert.equal(slotsPayload.length, 1);
  assert.equal(slotsPayload[0].id, "08:00");
  assert.equal(slotsPayload[0].startTimeIso, buildStartTimeIso(dateStr, "08:00"));
});

test("aggregateCourts filters courts for selected duration", async () => {
  const courtA = court("c1", "A");
  const courtB = court("c2", "B");
  const segmentsA = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "06:00", "06:30"),
      template("c1", "06:30", "07:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const segmentsB = buildCourtSegmentMap({
    dateStr,
    templates: [template("c2", "06:00", "06:30")],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const courts = await aggregateCourts(
    [
      legacyWindow(courtA, segmentsA),
      legacyWindow(courtB, segmentsB)
    ],
    "06:00",
    60,
    dateStr
  );
  assert.deepEqual(courts.map((row) => row.id), ["c1"]);
});

test("aggregateCourts returns privacyCurtainsAvailable flag", async () => {
  const courtA = {
    ...court("c1", "A"),
    privacyCurtainsAvailable: true
  };
  const segmentsA = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "06:00", "06:30"),
      template("c1", "06:30", "07:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  const courts = await aggregateCourts(
    [legacyWindow(courtA, segmentsA)],
    "06:00",
    60,
    dateStr
  );
  assert.equal(courts[0].privacyCurtainsAvailable, true);
  assert.equal(courts[0].facilities, undefined);
});

test("buildEndTimeIso maps 00:00 to next calendar day midnight", () => {
  assert.equal(buildEndTimeIso(dateStr, "00:00"), "2026-05-16T00:00:00.000Z");
  assert.equal(buildEndTimeIso(dateStr, "23:30"), "2026-05-15T23:30:00.000Z");
  assert.equal(templateEndMinutes("00:00"), 24 * 60);
  assert.equal(templateEndMinutes("23:30"), 23 * 60 + 30);
});

test("buildCourtSegmentMap keeps 23:30–00:00 midnight-closing template", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "23:00", "23:30"),
      template("c1", "23:30", "00:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });
  assert.ok(segments.has("23:30"));
  assert.equal(segments.get("23:30").available, true);
  assert.equal(segments.get("23:30").endMinutes, 24 * 60);
});

test("buildCourtSegmentMap detects booking overlap on midnight-ending segment", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "23:00", "23:30"),
      template("c1", "23:30", "00:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: [{
      courtId: "c1",
      startTime: new Date(buildStartTimeIso(dateStr, "23:00")),
      endTime: new Date(buildEndTimeIso(dateStr, "00:00"))
    }]
  });
  assert.equal(segments.get("23:00").available, false);
  assert.equal(segments.get("23:30").available, false);
});

test("last 60-min bookable start is 23:00 when templates close at midnight", () => {
  const segments = buildCourtSegmentMap({
    dateStr,
    templates: [
      template("c1", "22:30", "23:00"),
      template("c1", "23:00", "23:30"),
      template("c1", "23:30", "00:00")
    ],
    blockedTemplateIds: new Set(),
    blockedCourtIds: new Set(),
    bookings: []
  });

  assert.equal(courtSupportsDuration(segments, "23:00", 60), true);
  assert.equal(courtSupportsDuration(segments, "23:30", 60), false);

  const starts = aggregateStartTimes(
    dateStr,
    [legacyWindow(court("c1", "A"), segments)],
    null
  );
  assert.equal(starts[starts.length - 1].localTime, "23:00");
  assert.equal(starts.some((s) => s.localTime === "22:30"), true);
  assert.equal(starts.some((s) => s.localTime === "23:30"), false);
});
