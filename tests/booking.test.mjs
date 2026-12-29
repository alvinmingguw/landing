import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_CONFIG,
  buildBookingIcs,
  buildGoogleCalendarUrl,
  buildHostFeedIcs,
  generateDaySlots,
  getWeekOfMonth,
  parseIcsBusyRanges,
  renderAdminHtml,
  validateBookingInput,
} from "../workers/booking/worker.js";
import { formatDayHeader } from "../booking/booking.js";

test("generateDaySlots respects WIB weekdays, Saturday, Sunday, lead time, and booked slots", () => {
  // Saturday 2027-01-02 00:00 UTC = 07:00 WIB
  const nowMs = Date.parse("2027-01-02T00:00:00.000Z");
  const booked = new Set(["2027-01-02T06:00:00.000Z"]); // Sat 13:00 WIB
  const days = generateDaySlots({ nowMs, bookedStartSet: booked, daysCount: 4 });

  // Sat 2027-01-02: 10:00 WIB is < 4h lead (07:00+4=11:00), so only 13:00 WIB (booked)
  const sat = days.find((d) => d.date === "2027-01-02");
  assert.ok(sat, "Saturday should be present");
  assert.equal(sat.slots.length, 1);
  assert.equal(sat.slots[0].wibTime, "13:00");
  assert.equal(sat.slots[0].available, false);

  // Sun 2027-01-03: closed
  assert.equal(days.find((d) => d.date === "2027-01-03"), undefined);

  // Mon 2027-01-04: 4 slots
  const mon = days.find((d) => d.date === "2027-01-04");
  assert.ok(mon);
  assert.equal(mon.slots.length, 4);
  assert.ok(mon.slots.every((s) => s.available === true));
});

test("validateBookingInput accepts valid input and rejects honeypot/invalid fields", () => {
  const valid = validateBookingInput({
    topic: "it-cloud",
    startUtc: "2027-01-04T03:00:00.000Z",
    name: "Budi Santoso",
    email: "budi@example.com",
    notes: "Cloud migration chat",
    timezone: "Asia/Jakarta",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.email, "budi@example.com");

  assert.equal(validateBookingInput({ topic: "it-cloud", startUtc: "2027-01-04T03:00:00.000Z", name: "Bot", email: "b@x.com", website: "spam.com" }).ok, false);
  assert.equal(validateBookingInput({ topic: "nope", startUtc: "2027-01-04T03:00:00.000Z", name: "Budi", email: "b@x.com" }).ok, false);
  assert.equal(validateBookingInput({ topic: "it-cloud", startUtc: "2027-01-04T03:00:00.000Z", name: "B", email: "b@x.com" }).ok, false);
  assert.equal(validateBookingInput({ topic: "it-cloud", startUtc: "2027-01-04T03:00:00.000Z", name: "Budi", email: "not-an-email" }).ok, false);
});

test("buildGoogleCalendarUrl includes host email, topic, code, and UTC dates", () => {
  const url = buildGoogleCalendarUrl({
    code: "SM-ABC123",
    topicLabel: "IT & Cloud",
    startUtc: "2027-01-04T03:00:00.000Z",
    endUtc: "2027-01-04T04:00:00.000Z",
    notes: "Architecture review",
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname, "https://calendar.google.com/calendar/render");
  assert.equal(parsed.searchParams.get("add"), "alvin.mingguw@gmail.com");
  assert.equal(parsed.searchParams.get("dates"), "20270104T030000Z/20270104T040000Z");
  assert.ok(parsed.searchParams.get("text").includes("SM-ABC123"));
});

test("buildBookingIcs and buildHostFeedIcs produce valid RFC 5545 calendar output", () => {
  const ics = buildBookingIcs({
    code: "SM-XYZ789",
    topicLabel: "AI, RAG & Automation",
    startUtc: "2027-01-04T06:00:00.000Z",
    endUtc: "2027-01-04T07:00:00.000Z",
    name: "Sari",
    email: "sari@example.com",
    notes: "Line 1\nLine 2; test, ok",
    createdAt: "2026-12-29T12:00:00.000Z",
  });
  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("ORGANIZER;CN=Alvin Mingguw (Studio Mingguw):mailto:alvin.mingguw@gmail.com"));
  assert.ok(ics.includes("ATTENDEE;CN=Sari;RSVP=TRUE:mailto:sari@example.com"));
  assert.ok(ics.includes("BEGIN:VALARM"));
  assert.ok(ics.includes("Line 1\\nLine 2\\; test\\, ok"));

  const feed = buildHostFeedIcs([{
    code: "SM-XYZ789",
    topic: "ai-rag",
    slot_start_utc: "2027-01-04T06:00:00.000Z",
    slot_end_utc: "2027-01-04T07:00:00.000Z",
    name: "Sari",
    email: "sari@example.com",
    timezone: "Asia/Jakarta",
    notes: "",
    status: "confirmed",
    created_at: "2026-12-29T12:00:00.000Z",
  }]);
  assert.ok(feed.includes("X-WR-CALNAME:Studio Mingguw Bookings"));
  assert.ok(feed.includes("[Booked] AI\\, RAG & Automation — Sari"));
});

test("parseIcsBusyRanges parses active events and skips cancelled events", () => {
  const sample = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART:20270104T030000Z",
    "DTEND:20270104T040000Z",
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART:20270104T060000Z",
    "DTEND:20270104T070000Z",
    "STATUS:CANCELLED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const ranges = parseIcsBusyRanges(sample);
  assert.equal(ranges.length, 1);
  assert.equal(ranges[0].startMs, Date.parse("2027-01-04T03:00:00.000Z"));
});

test("getWeekOfMonth and formatDayHeader compute accurate day and week-of-month", () => {
  assert.equal(getWeekOfMonth("2026-12-30"), 5);
  assert.equal(getWeekOfMonth("2027-01-01"), 1);
  assert.equal(getWeekOfMonth("2027-01-05"), 2);

  const dec30Id = formatDayHeader("2026-12-30", "id");
  assert.equal(dec30Id.weekBadge, "Minggu ke-5");
  assert.ok(dec30Id.dayDate.includes("Rabu") && dec30Id.dayDate.includes("30"));

  const jan5En = formatDayHeader("2027-01-05", "en");
  assert.equal(jan5En.weekBadge, "Week 2");
  assert.ok(jan5En.dayDate.includes("Tue") && jan5En.dayDate.includes("5"));
});

test("generateDaySlots applies dynamic config and blockedDates (all_day & slots)", () => {
  const nowMs = Date.parse("2027-01-03T00:00:00.000Z");
  const customCfg = {
    ...DEFAULT_CONFIG,
    durationMin: 45,
    weekly: {
      ...DEFAULT_CONFIG.weekly,
      "2": { enabled: false, slots: [] }, // Disable Tuesday
    },
  };
  const blockedDates = [
    { date_wib: "2027-01-04", block_type: "slots", slots_json: JSON.stringify(["10:00", "15:00"]) },
    { date_wib: "2027-01-06", block_type: "all_day", slots_json: "[]" },
  ];
  const days = generateDaySlots({ nowMs, config: customCfg, blockedDates, daysCount: 6 });

  const mon = days.find((d) => d.date === "2027-01-04");
  assert.ok(mon);
  assert.deepEqual(mon.slots.map((s) => s.wibTime), ["13:00", "19:30"]);
  assert.equal(days.find((d) => d.date === "2027-01-05"), undefined); // Tuesday disabled
  assert.equal(days.find((d) => d.date === "2027-01-06"), undefined); // Wednesday holiday
});

test("renderAdminHtml contains all four host management sections, tabs, logout, approval workflow, search/filter/sort/CSV, and safe DOM", () => {
  const html = renderAdminHtml();
  assert.ok(html.includes("Jadwal Mingguan"));
  assert.ok(html.includes("Tanggal Libur"));
  assert.ok(html.includes("Google Calendar Sync"));
  assert.ok(html.includes("Booking Masuk"));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('href="/cdn-cgi/access/logout"'));
  assert.ok(html.includes('class="kpis"'));
  assert.ok(html.includes('id="cal-grid"'));
  assert.ok(html.includes('id="booking-search"'));
  assert.ok(html.includes('id="booking-sort"'));
  assert.ok(html.includes('id="booking-topic-filter"'));
  assert.ok(html.includes('id="export-csv"'));
  assert.ok(html.includes('id="cfg-approval"'));
  assert.ok(html.includes("Terima"));
  assert.ok(html.includes("Reject"));
  assert.ok(html.includes("Selesai"));
  assert.ok(!html.includes("innerHTML"), "renderAdminHtml must not use innerHTML");
});

test("buildHostFeedIcs marks pending bookings with [Pending]", () => {
  const feed = buildHostFeedIcs([{
    code: "SM-PND123",
    topic: "it-cloud",
    slot_start_utc: "2027-01-05T03:00:00.000Z",
    slot_end_utc: "2027-01-05T04:00:00.000Z",
    name: "Dewi",
    email: "dewi@example.com",
    timezone: "Asia/Jakarta",
    notes: "",
    status: "pending",
    created_at: "2026-12-29T12:00:00.000Z",
  }]);
  assert.ok(feed.includes("[Pending] IT & Cloud — Dewi"));
});
