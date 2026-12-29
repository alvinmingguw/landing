export const HOST_EMAIL = "alvin.mingguw@gmail.com";
export const HOST_NAME = "Alvin Mingguw (Studio Mingguw)";
export const HOST_WA = "6285777371049";
export const BOOKING_ORIGIN = "https://booking.alvinmingguw.biz.id";
export const ALLOWED_ORIGINS = new Set([
  "https://alvinmingguw.biz.id",
  "https://alvinmingguw.github.io",
]);

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const SESSION_MIN = 60;
export const MIN_LEAD_HOURS = 4;
export const LOOKAHEAD_DAYS = 21;
export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export const TOPICS = {
  "it-cloud": { id: "IT & Cloud", en: "IT & Cloud" },
  "ai-rag": { id: "AI, RAG & Automation", en: "AI, RAG & Automation" },
  "app-saas": { id: "App & SaaS", en: "App & SaaS" },
  "audio-tech": { id: "Audio & Broadcast Tech", en: "Audio & Broadcast Tech" },
};

const WEEKDAY_WIB_SLOTS = ["10:00", "13:00", "15:00", "19:30"];
const SATURDAY_WIB_SLOTS = ["10:00", "13:00"];
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

let busyCache = { url: "", fetchedAt: 0, ranges: [] };

export function toIcsUtc(isoOrMs) {
  const d = new Date(isoOrMs);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function parseIcsDate(raw) {
  const clean = String(raw || "").trim();
  const utc = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (utc) {
    return Date.UTC(+utc[1], +utc[2] - 1, +utc[3], +utc[4], +utc[5], +utc[6]);
  }
  const local = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (local) {
    return Date.UTC(+local[1], +local[2] - 1, +local[3], +local[4], +local[5], +local[6]) - WIB_OFFSET_MS;
  }
  const allDay = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (allDay) {
    return Date.UTC(+allDay[1], +allDay[2] - 1, +allDay[3], 0, 0, 0) - WIB_OFFSET_MS;
  }
  return null;
}

export function parseIcsBusyRanges(icsText) {
  if (!icsText || typeof icsText !== "string") return [];
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const ranges = [];
  for (const block of blocks) {
    const endIdx = block.indexOf("END:VEVENT");
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    if (/^STATUS:CANCELLED/m.test(body)) continue;
    const startMatch = body.match(/^DTSTART[^:\r\n]*:([^\r\n]+)/m);
    const endMatch = body.match(/^DTEND[^:\r\n]*:([^\r\n]+)/m);
    if (!startMatch) continue;
    const startMs = parseIcsDate(startMatch[1]);
    if (startMs === null) continue;
    let endMs = endMatch ? parseIcsDate(endMatch[1]) : startMs + 60 * 60 * 1000;
    if (endMs === null || endMs <= startMs) endMs = startMs + 60 * 60 * 1000;
    ranges.push({ startMs, endMs });
  }
  return ranges;
}

function wibDateKey(ms) {
  const shifted = new Date(ms + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function generateDaySlots({
  nowMs = Date.now(),
  bookedStartSet = new Set(),
  busyRanges = [],
  daysCount = LOOKAHEAD_DAYS,
} = {}) {
  const minStartMs = nowMs + MIN_LEAD_HOURS * 60 * 60 * 1000;
  const nowWib = new Date(nowMs + WIB_OFFSET_MS);
  const baseDayMs = Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), nowWib.getUTCDate());
  const days = [];

  for (let offset = 0; offset < daysCount; offset++) {
    const dayWibMidnight = baseDayMs + offset * 24 * 60 * 60 * 1000;
    const dow = new Date(dayWibMidnight).getUTCDay(); // 0=Sun, 6=Sat
    const times = dow === 0 ? [] : dow === 6 ? SATURDAY_WIB_SLOTS : WEEKDAY_WIB_SLOTS;
    if (!times.length) continue;

    const dateStr = wibDateKey(dayWibMidnight - WIB_OFFSET_MS);
    const slots = [];
    for (const hhmm of times) {
      const [hh, mm] = hhmm.split(":").map(Number);
      const startMs = dayWibMidnight + (hh * 60 + mm) * 60 * 1000 - WIB_OFFSET_MS;
      const endMs = startMs + SESSION_MIN * 60 * 1000;
      if (startMs < minStartMs) continue;
      const startUtc = new Date(startMs).toISOString();
      const endUtc = new Date(endMs).toISOString();
      const isBooked = bookedStartSet.has(startUtc);
      const isBusy = busyRanges.some((r) => startMs < r.endMs && endMs > r.startMs);
      slots.push({
        startUtc,
        endUtc,
        wibTime: hhmm,
        available: !isBooked && !isBusy,
      });
    }
    if (slots.length) days.push({ date: dateStr, slots });
  }
  return days;
}

export function validateBookingInput(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "invalid_payload" };
  }
  if (typeof payload.website === "string" && payload.website.trim().length > 0) {
    return { ok: false, error: "invalid_request" };
  }
  const topic = String(payload.topic || "").trim();
  if (!Object.hasOwn(TOPICS, topic)) {
    return { ok: false, error: "invalid_topic" };
  }
  const startRaw = String(payload.startUtc || "").trim();
  const startMs = Date.parse(startRaw);
  if (!Number.isFinite(startMs)) {
    return { ok: false, error: "invalid_slot" };
  }
  const startUtc = new Date(startMs).toISOString();
  const name = String(payload.name || "").trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "invalid_name" };
  }
  const email = String(payload.email || "").trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: "invalid_email" };
  }
  const notes = String(payload.notes || "").trim().slice(0, 600);
  const timezone = String(payload.timezone || "Asia/Jakarta").trim().slice(0, 64) || "Asia/Jakarta";
  return {
    ok: true,
    value: { topic, startUtc, startMs, name, email, notes, timezone },
  };
}

export function buildGoogleCalendarUrl({ code, topicLabel, startUtc, endUtc, notes }) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Studio Mingguw — ${topicLabel} (${code})`,
    dates: `${toIcsUtc(startUtc)}/${toIcsUtc(endUtc)}`,
    details: [
      `Booking Ref: ${code}`,
      `Topic: ${topicLabel}`,
      notes ? `Notes: ${notes}` : "",
      "Host: Alvin Mingguw · https://alvinmingguw.biz.id",
    ]
      .filter(Boolean)
      .join("\n"),
    location: "Online (link menyusul via Email/WhatsApp)",
    add: HOST_EMAIL,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildBookingIcs({ code, topicLabel, startUtc, endUtc, name, email, notes, createdAt }) {
  const desc = [
    `Booking Ref: ${code}`,
    `Topic: ${topicLabel}`,
    `Guest: ${name} (${email})`,
    notes ? `Notes: ${notes}` : "",
    "Host: Alvin Mingguw · https://alvinmingguw.biz.id",
  ]
    .filter(Boolean)
    .join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Studio Mingguw//Consultation Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${code}@booking.alvinmingguw.biz.id`,
    `DTSTAMP:${toIcsUtc(createdAt || Date.now())}`,
    `DTSTART:${toIcsUtc(startUtc)}`,
    `DTEND:${toIcsUtc(endUtc)}`,
    `SUMMARY:${escapeIcsText(`Studio Mingguw — ${topicLabel} (${code})`)}`,
    `DESCRIPTION:${escapeIcsText(desc)}`,
    "LOCATION:Online (link via Email/WhatsApp)",
    `ORGANIZER;CN=${escapeIcsText(HOST_NAME)}:mailto:${HOST_EMAIL}`,
    `ATTENDEE;CN=${escapeIcsText(name)};RSVP=TRUE:mailto:${email}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Consultation ${code} starts in 15 min`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

export function buildHostFeedIcs(bookings) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Studio Mingguw//Host Bookings Feed//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Studio Mingguw Bookings",
    "X-WR-TIMEZONE:Asia/Jakarta",
  ];
  for (const row of bookings) {
    const topicLabel = TOPICS[row.topic]?.en || row.topic;
    const desc = [
      `Ref: ${row.code}`,
      `Guest: ${row.name} (${row.email})`,
      `TZ: ${row.timezone || "Asia/Jakarta"}`,
      row.notes ? `Notes: ${row.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${row.code}@booking.alvinmingguw.biz.id`,
      `DTSTAMP:${toIcsUtc(row.created_at || Date.now())}`,
      `DTSTART:${toIcsUtc(row.slot_start_utc)}`,
      `DTEND:${toIcsUtc(row.slot_end_utc)}`,
      `SUMMARY:${escapeIcsText(`[Booked] ${topicLabel} — ${row.name}`)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      `STATUS:${row.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function buildWhatsappUrl({ code, topicLabel, startUtc, name }) {
  const wibTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(startUtc));
  const text = `Halo Alvin, saya ${name} sudah book sesi konsultasi ${topicLabel} (${code}) untuk ${wibTime} WIB.`;
  return `https://wa.me/${HOST_WA}?text=${encodeURIComponent(text)}`;
}

function buildMailtoUrl({ code, topicLabel, startUtc, name, notes }) {
  const wibTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false,
  }).format(new Date(startUtc));
  const subject = `[${code}] Consultation — ${topicLabel}`;
  const body = `Hi Alvin,\n\nI booked a consultation session:\n- Ref: ${code}\n- Topic: ${topicLabel}\n- Time: ${wibTime} WIB\n- Name: ${name}\n${notes ? `- Notes: ${notes}\n` : ""}`;
  return `mailto:${HOST_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "SM-";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(request),
    },
  });
}

async function fetchBusyRanges(env) {
  const url = env.GOOGLE_CALENDAR_ICS_URL;
  if (!url) return [];
  const now = Date.now();
  if (busyCache.url === url && now - busyCache.fetchedAt < 5 * 60 * 1000) {
    return busyCache.ranges;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const text = await res.text();
    const ranges = parseIcsBusyRanges(text);
    busyCache = { url, fetchedAt: now, ranges };
    return ranges;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function getBookedStartSet(env) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const result = await env.DB.prepare(
    "SELECT slot_start_utc FROM bookings WHERE status != 'cancelled' AND slot_start_utc >= ?",
  )
    .bind(since)
    .all();
  return new Set((result.results || []).map((r) => r.slot_start_utc));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (request.method === "GET" && pathname === "/") {
      return Response.redirect("https://alvinmingguw.biz.id/#konsultasi", 302);
    }

    if (request.method === "GET" && pathname === "/api/health") {
      return jsonResponse(request, { ok: true, service: "studio-booking" });
    }

    if (request.method === "GET" && pathname === "/api/availability") {
      const [bookedStartSet, busyRanges] = await Promise.all([
        getBookedStartSet(env),
        fetchBusyRanges(env),
      ]);
      const days = generateDaySlots({ bookedStartSet, busyRanges });
      return jsonResponse(request, {
        timezone: "Asia/Jakarta",
        durationMin: SESSION_MIN,
        rateLabel: { id: "Mulai Rp 500.000/sesi", en: "From Rp 500,000/session" },
        topics: TOPICS,
        days,
      });
    }

    if (request.method === "POST" && pathname === "/api/bookings") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, { error: "invalid_json" }, 400);
      }
      const parsed = validateBookingInput(body);
      if (!parsed.ok) {
        return jsonResponse(request, { error: parsed.error }, 400);
      }
      const { topic, startUtc, name, email, notes, timezone } = parsed.value;

      // Rate limit: 5 bookings per IP per hour
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const ipHash = await sha256Hex(ip + ":studio-booking-rl");
      const cutoff = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
      await env.DB.prepare("DELETE FROM rate_limits WHERE created_at < ?").bind(cutoff).run();
      const countRow = await env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM rate_limits WHERE ip_hash = ? AND created_at >= ?",
      )
        .bind(ipHash, cutoff)
        .first();
      if ((countRow?.cnt || 0) >= RATE_LIMIT_MAX) {
        return jsonResponse(request, { error: "rate_limited" }, 429);
      }

      const [bookedStartSet, busyRanges] = await Promise.all([
        getBookedStartSet(env),
        fetchBusyRanges(env),
      ]);
      const validDays = generateDaySlots({ bookedStartSet, busyRanges });
      let matchedSlot = null;
      for (const day of validDays) {
        for (const s of day.slots) {
          if (s.startUtc === startUtc) {
            matchedSlot = s;
            break;
          }
        }
        if (matchedSlot) break;
      }
      if (!matchedSlot) {
        return jsonResponse(request, { error: "invalid_slot" }, 400);
      }
      if (!matchedSlot.available) {
        return jsonResponse(request, { error: "slot_taken" }, 409);
      }

      const code = randomCode();
      const manageToken = randomToken();
      const manageTokenHash = await sha256Hex(manageToken);
      const createdAt = new Date().toISOString();

      try {
        await env.DB.prepare(
          `INSERT INTO bookings (code, topic, slot_start_utc, slot_end_utc, name, email, notes, timezone, status, manage_token_hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`,
        )
          .bind(
            code,
            topic,
            matchedSlot.startUtc,
            matchedSlot.endUtc,
            name,
            email,
            notes,
            timezone,
            manageTokenHash,
            createdAt,
          )
          .run();
      } catch (err) {
        if (/UNIQUE/i.test(String(err))) {
          return jsonResponse(request, { error: "slot_taken" }, 409);
        }
        return jsonResponse(request, { error: "storage_error" }, 500);
      }

      await env.DB.prepare("INSERT INTO rate_limits (ip_hash, created_at) VALUES (?, ?)")
        .bind(ipHash, createdAt)
        .run();

      const topicLabel = TOPICS[topic].en;
      const googleCalendarUrl = buildGoogleCalendarUrl({
        code,
        topicLabel,
        startUtc: matchedSlot.startUtc,
        endUtc: matchedSlot.endUtc,
        notes,
      });
      const icsUrl = `${BOOKING_ORIGIN}/api/bookings/${code}/calendar.ics?token=${encodeURIComponent(manageToken)}`;
      const whatsappUrl = buildWhatsappUrl({
        code,
        topicLabel,
        startUtc: matchedSlot.startUtc,
        name,
      });
      const mailtoUrl = buildMailtoUrl({
        code,
        topicLabel,
        startUtc: matchedSlot.startUtc,
        name,
        notes,
      });

      return jsonResponse(
        request,
        {
          code,
          topic,
          topicLabel,
          startUtc: matchedSlot.startUtc,
          endUtc: matchedSlot.endUtc,
          durationMin: SESSION_MIN,
          manageToken,
          googleCalendarUrl,
          icsUrl,
          whatsappUrl,
          mailtoUrl,
        },
        201,
      );
    }

    const icsMatch = pathname.match(/^\/api\/bookings\/(SM-[A-Z0-9]{6})\/calendar\.ics$/);
    if (request.method === "GET" && icsMatch) {
      const code = icsMatch[1];
      const token = url.searchParams.get("token") || "";
      if (!token) return new Response("Missing token", { status: 401 });
      const row = await env.DB.prepare("SELECT * FROM bookings WHERE code = ?").bind(code).first();
      if (!row) return new Response("Not found", { status: 404 });
      const hash = await sha256Hex(token);
      if (!constantTimeEqual(hash, row.manage_token_hash)) {
        return new Response("Forbidden", { status: 403 });
      }
      const ics = buildBookingIcs({
        code: row.code,
        topicLabel: TOPICS[row.topic]?.en || row.topic,
        startUtc: row.slot_start_utc,
        endUtc: row.slot_end_utc,
        name: row.name,
        email: row.email,
        notes: row.notes,
        createdAt: row.created_at,
      });
      return new Response(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="Studio-Mingguw-${code}.ics"`,
          "Cache-Control": "no-store",
          ...corsHeaders(request),
        },
      });
    }

    const cancelMatch = pathname.match(/^\/api\/bookings\/(SM-[A-Z0-9]{6})\/cancel$/);
    if (request.method === "POST" && cancelMatch) {
      const code = cancelMatch[1];
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, { error: "invalid_json" }, 400);
      }
      const token = String(body?.token || "");
      if (!token) return jsonResponse(request, { error: "missing_token" }, 401);
      const row = await env.DB.prepare("SELECT code, status, manage_token_hash FROM bookings WHERE code = ?")
        .bind(code)
        .first();
      if (!row) return jsonResponse(request, { error: "not_found" }, 404);
      const hash = await sha256Hex(token);
      if (!constantTimeEqual(hash, row.manage_token_hash)) {
        return jsonResponse(request, { error: "forbidden" }, 403);
      }
      await env.DB.prepare("UPDATE bookings SET status = 'cancelled' WHERE code = ?").bind(code).run();
      return jsonResponse(request, { ok: true, code, status: "cancelled" });
    }

    if (request.method === "GET" && pathname === "/api/host/feed.ics") {
      const key = url.searchParams.get("key") || "";
      if (!env.HOST_FEED_KEY || !constantTimeEqual(key, env.HOST_FEED_KEY)) {
        return new Response("Forbidden", { status: 403 });
      }
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const res = await env.DB.prepare(
        "SELECT * FROM bookings WHERE status != 'cancelled' AND slot_start_utc >= ? ORDER BY slot_start_utc ASC",
      )
        .bind(since)
        .all();
      const ics = buildHostFeedIcs(res.results || []);
      return new Response(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    return jsonResponse(request, { error: "not_found" }, 404);
  },
};
