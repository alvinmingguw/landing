export const HOST_EMAIL = "alvin.mingguw@gmail.com";
export const HOST_NAME = "Alvin Mingguw (Studio Mingguw)";
export const HOST_WA = "6285777371049";
export const BOOKING_ORIGIN = "https://booking.alvinmingguw.biz.id";
export const ALLOWED_ORIGINS = new Set([
  "https://alvinmingguw.biz.id",
  "https://alvinmingguw.github.io",
]);

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export const TOPICS = {
  "it-cloud": { id: "IT & Cloud", en: "IT & Cloud" },
  "ai-rag": { id: "AI, RAG & Automation", en: "AI, RAG & Automation" },
  "app-saas": { id: "App & SaaS", en: "App & SaaS" },
  "audio-tech": { id: "Audio & Broadcast Tech", en: "Audio & Broadcast Tech" },
};

export const DEFAULT_CONFIG = {
  weekly: {
    "0": { enabled: false, slots: [] },
    "1": { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] },
    "2": { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] },
    "3": { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] },
    "4": { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] },
    "5": { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] },
    "6": { enabled: true, slots: ["10:00", "13:00"] },
  },
  durationMin: 60,
  minLeadHours: 4,
  lookaheadDays: 28,
  rateId: "Mulai Rp 500.000/sesi",
  rateEn: "From Rp 500,000/session",
  gcalIcsUrl: "",
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const HHMM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

let busyCache = { url: "", fetchedAt: 0, ranges: [] };
let jwksCache = { url: "", fetchedAt: 0, keys: [] };

export function normalizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const weekly = {};
  for (let d = 0; d <= 6; d++) {
    const key = String(d);
    const inDay = src.weekly?.[key] || DEFAULT_CONFIG.weekly[key];
    const cleanSlots = Array.isArray(inDay.slots)
      ? [...new Set(inDay.slots.map((s) => String(s).trim()).filter((s) => HHMM_RE.test(s)))].sort()
      : [...DEFAULT_CONFIG.weekly[key].slots];
    weekly[key] = {
      enabled: Boolean(inDay.enabled) && cleanSlots.length > 0,
      slots: cleanSlots,
    };
  }
  const durationMin = Math.min(180, Math.max(15, Number(src.durationMin) || DEFAULT_CONFIG.durationMin));
  const minLeadHours = Math.min(168, Math.max(0, Number(src.minLeadHours ?? DEFAULT_CONFIG.minLeadHours)));
  const lookaheadDays = Math.min(60, Math.max(7, Number(src.lookaheadDays) || DEFAULT_CONFIG.lookaheadDays));
  const rateId = String(src.rateId || DEFAULT_CONFIG.rateId).trim().slice(0, 60) || DEFAULT_CONFIG.rateId;
  const rateEn = String(src.rateEn || DEFAULT_CONFIG.rateEn).trim().slice(0, 60) || DEFAULT_CONFIG.rateEn;
  const gcalIcsUrl = typeof src.gcalIcsUrl === "string" ? src.gcalIcsUrl.trim() : "";
  return { weekly, durationMin, minLeadHours, lookaheadDays, rateId, rateEn, gcalIcsUrl };
}

export function getWeekOfMonth(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  return Math.floor((firstDow + d - 1) / 7) + 1;
}

export function toIcsUtc(isoOrMs) {
  return new Date(isoOrMs).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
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
  if (utc) return Date.UTC(+utc[1], +utc[2] - 1, +utc[3], +utc[4], +utc[5], +utc[6]);
  const local = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (local) return Date.UTC(+local[1], +local[2] - 1, +local[3], +local[4], +local[5], +local[6]) - WIB_OFFSET_MS;
  const allDay = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (allDay) return Date.UTC(+allDay[1], +allDay[2] - 1, +allDay[3], 0, 0, 0) - WIB_OFFSET_MS;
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
  config = DEFAULT_CONFIG,
  blockedDates = [],
  bookedStartSet = new Set(),
  busyRanges = [],
  daysCount,
} = {}) {
  const cfg = normalizeConfig(config);
  const totalDays = daysCount ?? cfg.lookaheadDays;
  const minStartMs = nowMs + cfg.minLeadHours * 60 * 60 * 1000;
  const nowWib = new Date(nowMs + WIB_OFFSET_MS);
  const baseDayMs = Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), nowWib.getUTCDate());

  const allDayBlocked = new Set();
  const blockedSlotsByDate = new Map();
  for (const row of blockedDates || []) {
    const dateKey = row.date_wib || row.dateWib || "";
    if (!DATE_RE.test(dateKey)) continue;
    const type = row.block_type || row.blockType || "all_day";
    if (type === "all_day") {
      allDayBlocked.add(dateKey);
    } else {
      let arr = [];
      if (Array.isArray(row.slots)) arr = row.slots;
      else if (typeof row.slots_json === "string") {
        try { arr = JSON.parse(row.slots_json); } catch { arr = []; }
      }
      if (!blockedSlotsByDate.has(dateKey)) blockedSlotsByDate.set(dateKey, new Set());
      const target = blockedSlotsByDate.get(dateKey);
      for (const s of arr) target.add(String(s).trim());
    }
  }

  const days = [];
  for (let offset = 0; offset < totalDays; offset++) {
    const dayWibMidnight = baseDayMs + offset * 24 * 60 * 60 * 1000;
    const dow = new Date(dayWibMidnight).getUTCDay();
    const dayCfg = cfg.weekly[String(dow)];
    if (!dayCfg || !dayCfg.enabled || !dayCfg.slots.length) continue;

    const dateStr = wibDateKey(dayWibMidnight - WIB_OFFSET_MS);
    if (allDayBlocked.has(dateStr)) continue;
    const blockedHours = blockedSlotsByDate.get(dateStr) || new Set();

    const slots = [];
    for (const hhmm of dayCfg.slots) {
      if (blockedHours.has(hhmm)) continue;
      const [hh, mm] = hhmm.split(":").map(Number);
      const startMs = dayWibMidnight + (hh * 60 + mm) * 60 * 1000 - WIB_OFFSET_MS;
      const endMs = startMs + cfg.durationMin * 60 * 1000;
      if (startMs < minStartMs) continue;
      const startUtc = new Date(startMs).toISOString();
      const endUtc = new Date(endMs).toISOString();
      const isBooked = bookedStartSet.has(startUtc);
      const isBusy = busyRanges.some((r) => startMs < r.endMs && endMs > r.startMs);
      slots.push({ startUtc, endUtc, wibTime: hhmm, available: !isBooked && !isBusy });
    }
    if (slots.length) days.push({ date: dateStr, slots });
  }
  return days;
}

export function validateBookingInput(payload) {
  if (!payload || typeof payload !== "object") return { ok: false, error: "invalid_payload" };
  if (typeof payload.website === "string" && payload.website.trim().length > 0) return { ok: false, error: "invalid_request" };
  const topic = String(payload.topic || "").trim();
  if (!Object.hasOwn(TOPICS, topic)) return { ok: false, error: "invalid_topic" };
  const startRaw = String(payload.startUtc || "").trim();
  const startMs = Date.parse(startRaw);
  if (!Number.isFinite(startMs)) return { ok: false, error: "invalid_slot" };
  const startUtc = new Date(startMs).toISOString();
  const name = String(payload.name || "").trim();
  if (name.length < 2 || name.length > 80) return { ok: false, error: "invalid_name" };
  const email = String(payload.email || "").trim().toLowerCase();
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "invalid_email" };
  const notes = String(payload.notes || "").trim().slice(0, 600);
  const timezone = String(payload.timezone || "Asia/Jakarta").trim().slice(0, 64) || "Asia/Jakarta";
  return { ok: true, value: { topic, startUtc, startMs, name, email, notes, timezone } };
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
    ].filter(Boolean).join("\n"),
    location: "Online (link via Email/WhatsApp)",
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
  ].filter(Boolean).join("\n");
  return [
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
  ].join("\r\n") + "\r\n";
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
    ].filter(Boolean).join("\n");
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
    timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(startUtc));
  const text = `Halo Alvin, saya ${name} sudah book sesi konsultasi ${topicLabel} (${code}) untuk ${wibTime} WIB.`;
  return `https://wa.me/${HOST_WA}?text=${encodeURIComponent(text)}`;
}

function buildMailtoUrl({ code, topicLabel, startUtc, name, notes }) {
  const wibTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short", hour12: false,
  }).format(new Date(startUtc));
  const subject = `[${code}] Consultation — ${topicLabel}`;
  const body = `Hi Alvin,\n\nI booked a consultation session:\n- Ref: ${code}\n- Topic: ${topicLabel}\n- Time: ${wibTime} WIB\n- Name: ${name}${notes ? `\n- Notes: ${notes}` : ""}`;
  return `mailto:${HOST_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function sha256Hex(input) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return "SM-" + [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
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

function base64UrlToBytes(b64u) {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

export async function verifyAccessJwt(token, { aud, teamDomain }) {
  if (!token || !aud || !teamDomain) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || !header.kid) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return null;
  if (String(payload.email || "").toLowerCase() !== HOST_EMAIL) return null;

  const certsUrl = `https://${teamDomain}/cdn-cgi/access/certs`;
  const now = Date.now();
  if (jwksCache.url !== certsUrl || now - jwksCache.fetchedAt > 60 * 60 * 1000 || !jwksCache.keys.length) {
    const res = await fetch(certsUrl);
    if (!res.ok) return null;
    const data = await res.json();
    jwksCache = { url: certsUrl, fetchedAt: now, keys: data.keys || [] };
  }
  const jwk = jwksCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const sig = base64UrlToBytes(parts[2]);
  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, data);
  return ok ? payload : null;
}

async function requireAdmin(request, env) {
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || getCookie(request, "CF_Authorization");
  return verifyAccessJwt(token, { aud: env.ACCESS_AUD, teamDomain: env.ACCESS_TEAM_DOMAIN });
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function jsonResponse(request, data, status = 200, withCors = true) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(withCors ? corsHeaders(request) : {}),
    },
  });
}

async function loadDbConfig(env) {
  const row = await env.DB.prepare("SELECT * FROM schedule_config WHERE id = 1").first().catch(() => null);
  if (!row) return normalizeConfig(DEFAULT_CONFIG);
  let weekly = DEFAULT_CONFIG.weekly;
  try { weekly = JSON.parse(row.weekly_json); } catch {}
  return normalizeConfig({
    weekly,
    durationMin: row.duration_min,
    minLeadHours: row.min_lead_hours,
    lookaheadDays: row.lookahead_days,
    rateId: row.rate_id,
    rateEn: row.rate_en,
    gcalIcsUrl: row.gcal_ics_url || "",
  });
}

async function loadBlockedDates(env) {
  const today = wibDateKey(Date.now());
  const res = await env.DB.prepare("SELECT * FROM blocked_dates WHERE date_wib >= ? ORDER BY date_wib ASC, id ASC")
    .bind(today)
    .all()
    .catch(() => ({ results: [] }));
  return res.results || [];
}

async function fetchBusyRanges(env, dbConfig) {
  const url = (dbConfig?.gcalIcsUrl || env.GOOGLE_CALENDAR_ICS_URL || "").trim();
  if (!url) return [];
  const now = Date.now();
  if (busyCache.url === url && now - busyCache.fetchedAt < 5 * 60 * 1000) return busyCache.ranges;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const ranges = parseIcsBusyRanges(await res.text());
    busyCache = { url, fetchedAt: now, ranges };
    return ranges;
  } catch { return []; } finally { clearTimeout(timer); }
}

async function getBookedStartSet(env) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const result = await env.DB.prepare("SELECT slot_start_utc FROM bookings WHERE status != 'cancelled' AND slot_start_utc >= ?").bind(since).all();
  return new Set((result.results || []).map((r) => r.slot_start_utc));
}

function maskUrl(raw) {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    return `${u.origin}/...${u.pathname.slice(-14)}`;
  } catch {
    return "configured";
  }
}

function expandDateRange(fromStr, toStr) {
  if (!DATE_RE.test(fromStr)) return [];
  const endStr = DATE_RE.test(toStr) && toStr >= fromStr ? toStr : fromStr;
  const out = [];
  const start = new Date(fromStr + "T00:00:00Z");
  const end = new Date(endStr + "T00:00:00Z");
  for (let cur = new Date(start); cur <= end && out.length < 60; cur.setUTCDate(cur.getUTCDate() + 1)) {
    out.push(cur.toISOString().slice(0, 10));
  }
  return out;
}

export function renderAdminHtml() {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Studio Mingguw · Booking Admin</title>
<style>
  :root{--paper:#fff9ed;--ink:#201d1b;--accent:#f54a29;--sub:#514d45;--rule:#cec7ba;--gold:#ffce54;--surface:#ffffff;}
  .dark{--paper:#211f1e;--ink:#fff7e7;--accent:#ff6946;--sub:#d9d0bd;--rule:#524c44;--surface:#2a2725;}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font:500 15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
  .wrap{width:min(94%,1040px);margin:0 auto;padding:24px 0 64px;}
  header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:18px;border-bottom:2px solid var(--ink);margin-bottom:24px;}
  h1{font-size:clamp(24px,4vw,34px);letter-spacing:-.04em;margin:0;}
  h2{font-size:20px;letter-spacing:-.03em;margin:0 0 12px;}
  .tag{font:700 11px/1.2 "Courier New",monospace;text-transform:uppercase;letter-spacing:.06em;color:var(--accent);}
  .panel{background:var(--surface);border:2px solid var(--ink);border-radius:20px;box-shadow:4px 5px 0 var(--ink);padding:20px;margin-bottom:22px;}
  .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:0 15px;border-radius:999px;border:1.8px solid var(--ink);background:var(--surface);color:var(--ink);font:700 13.5px/1 inherit;cursor:pointer;}
  .btn.primary{background:var(--ink);color:var(--paper);}
  .btn:hover{background:var(--gold);color:#201d1b;}
  .btn.danger{border-color:#c43b24;color:#c43b24;}
  input,select,textarea{min-height:40px;padding:6px 11px;border:1.6px solid var(--ink);border-radius:10px;background:var(--paper);color:var(--ink);font:inherit;}
  .day-row{display:grid;grid-template-columns:120px 1fr auto;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--rule);}
  .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
  .chip{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;border:1.4px solid var(--ink);font-size:13px;font-weight:700;background:var(--paper);}
  .chip button{border:0;background:none;color:var(--accent);font-weight:900;cursor:pointer;padding:0 2px;}
  .settings-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:16px 0;}
  .field{display:grid;gap:4px;font-size:13px;font-weight:700;}
  .list-item{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--rule);}
  .muted{color:var(--sub);font-size:13.5px;}
  .status{margin-left:8px;font-weight:700;font-size:13px;color:var(--accent);}
  @media(max-width:680px){.day-row{grid-template-columns:1fr;}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="tag">Studio Mingguw · Host Admin</div>
      <h1>Booking &amp; Availability</h1>
    </div>
    <div class="row">
      <button class="btn" id="theme-btn" type="button">Theme</button>
      <a class="btn" href="https://alvinmingguw.biz.id/#konsultasi">Open Site ↗</a>
    </div>
  </header>

  <section class="panel" id="sec-weekly">
    <div class="row" style="justify-content:space-between;margin-bottom:10px;">
      <h2>1. Jadwal Mingguan (WIB)</h2>
      <button class="btn" id="copy-mon" type="button">Copy Senin → Sen–Jum</button>
    </div>
    <div id="weekly-list"></div>
    <div class="settings-grid">
      <label class="field">Durasi (menit)<select id="cfg-duration"><option value="30">30</option><option value="45">45</option><option value="60">60</option><option value="90">90</option></select></label>
      <label class="field">Lead time (jam)<select id="cfg-lead"><option value="2">2 jam</option><option value="4">4 jam</option><option value="12">12 jam</option><option value="24">24 jam</option></select></label>
      <label class="field">Lookahead (hari)<select id="cfg-lookahead"><option value="14">14 hari</option><option value="21">21 hari</option><option value="28">28 hari</option><option value="45">45 hari</option></select></label>
      <label class="field">Rate ID<input id="cfg-rate-id" type="text" maxlength="60" /></label>
      <label class="field">Rate EN<input id="cfg-rate-en" type="text" maxlength="60" /></label>
    </div>
    <div class="row">
      <button class="btn primary" id="save-cfg" type="button">Save Jadwal</button>
      <span class="status" id="cfg-status"></span>
    </div>
  </section>

  <section class="panel" id="sec-blocks">
    <h2>2. Tanggal Libur &amp; Blokir Jam</h2>
    <div class="row" style="margin-bottom:12px;">
      <input id="blk-from" type="date" aria-label="Dari tanggal" />
      <input id="blk-to" type="date" aria-label="Sampai tanggal" />
      <select id="blk-type"><option value="all_day">Libur seharian</option><option value="slots">Blokir jam tertentu</option></select>
      <input id="blk-slots" type="text" placeholder="10:00, 15:00" style="display:none;width:150px;" />
      <input id="blk-reason" type="text" placeholder="Catatan (private)" maxlength="80" />
      <button class="btn primary" id="add-blk" type="button">+ Block</button>
      <span class="status" id="blk-status"></span>
    </div>
    <div id="blocks-list"></div>
  </section>

  <section class="panel" id="sec-gcal">
    <h2>3. Google Calendar Sync</h2>
    <p class="muted" style="margin-top:0;">Paste <em>Secret address in iCal format</em> dari Google Calendar kamu supaya event sibuk otomatis nutup slot booking.</p>
    <div class="row" style="margin-bottom:10px;">
      <input id="gcal-url" type="url" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" style="flex:1 1 320px;" />
      <button class="btn primary" id="save-gcal" type="button">Test &amp; Save</button>
      <button class="btn" id="clear-gcal" type="button">Disconnect</button>
    </div>
    <div class="muted" id="gcal-status"></div>
    <hr style="border:0;border-top:1px solid var(--rule);margin:16px 0;" />
    <div class="field">
      <span>Host Feed URL (subscribe di Google Calendar → Other calendars → From URL)</span>
      <div class="row">
        <input id="host-feed" type="text" readonly style="flex:1 1 320px;" />
        <button class="btn" id="copy-feed" type="button">Copy URL</button>
      </div>
    </div>
  </section>

  <section class="panel" id="sec-bookings">
    <h2>4. Booking Masuk</h2>
    <div id="bookings-list"></div>
  </section>
</div>
<script>
const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
let state = { config: null, blockedDates: [], bookings: [], hostFeedUrl: "" };

function fmtDateWeek(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const wk = Math.floor((firstDow + d - 1) / 7) + 1;
  const label = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(dateStr + "T00:00:00Z"));
  return label + " · Minggu ke-" + wk;
}

document.getElementById("theme-btn").onclick = () => document.documentElement.classList.toggle("dark");
document.getElementById("blk-type").onchange = (e) => {
  document.getElementById("blk-slots").style.display = e.target.value === "slots" ? "inline-block" : "none";
};

function renderWeekly() {
  const wrap = document.getElementById("weekly-list");
  wrap.replaceChildren();
  const cfg = state.config;
  for (const d of DAY_ORDER) {
    const k = String(d);
    const dayCfg = cfg.weekly[k] || { enabled: false, slots: [] };
    const row = document.createElement("div");
    row.className = "day-row";
    const toggle = document.createElement("label");
    toggle.style.cssText = "display:flex;align-items:center;gap:8px;font-weight:750;";
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = dayCfg.enabled;
    cb.onchange = () => { dayCfg.enabled = cb.checked; };
    toggle.append(cb, DAY_NAMES[d]);

    const chips = document.createElement("div");
    chips.className = "chips";
    for (const s of dayCfg.slots) {
      const ch = document.createElement("span");
      ch.className = "chip";
      ch.textContent = s;
      const x = document.createElement("button");
      x.type = "button"; x.textContent = "×";
      x.onclick = () => { dayCfg.slots = dayCfg.slots.filter(v => v !== s); renderWeekly(); };
      ch.append(x);
      chips.append(ch);
    }

    const addWrap = document.createElement("div");
    addWrap.className = "row";
    const inp = document.createElement("input");
    inp.type = "time"; inp.value = "14:00"; inp.style.minHeight = "34px";
    const addBtn = document.createElement("button");
    addBtn.type = "button"; addBtn.className = "btn"; addBtn.style.minHeight = "34px"; addBtn.textContent = "+ Jam";
    addBtn.onclick = () => {
      if (!inp.value) return;
      dayCfg.slots = [...new Set([...dayCfg.slots, inp.value])].sort();
      dayCfg.enabled = true;
      renderWeekly();
    };
    addWrap.append(inp, addBtn);
    row.append(toggle, chips, addWrap);
    wrap.append(row);
  }
  document.getElementById("cfg-duration").value = String(cfg.durationMin);
  document.getElementById("cfg-lead").value = String(cfg.minLeadHours);
  document.getElementById("cfg-lookahead").value = String(cfg.lookaheadDays);
  document.getElementById("cfg-rate-id").value = cfg.rateId;
  document.getElementById("cfg-rate-en").value = cfg.rateEn;
}

function renderBlocks() {
  const wrap = document.getElementById("blocks-list");
  wrap.replaceChildren();
  if (!state.blockedDates.length) {
    wrap.innerHTML = '<p class="muted">Belum ada tanggal libur / blokir jam.</p>';
    return;
  }
  for (const b of state.blockedDates) {
    const item = document.createElement("div");
    item.className = "list-item";
    const info = document.createElement("div");
    const slots = b.block_type === "slots" ? " (" + (JSON.parse(b.slots_json || "[]").join(", ")) + ")" : " (Libur seharian)";
    info.innerHTML = "<strong>" + fmtDateWeek(b.date_wib) + "</strong>" + slots + (b.reason ? ' <span class="muted">— ' + b.reason + "</span>" : "");
    const del = document.createElement("button");
    del.type = "button"; del.className = "btn danger"; del.textContent = "Hapus";
    del.onclick = async () => {
      await fetch("/admin/api/blocks/" + b.id, { method: "DELETE" });
      await load();
    };
    item.append(info, del);
    wrap.append(item);
  }
}

function renderBookings() {
  const wrap = document.getElementById("bookings-list");
  wrap.replaceChildren();
  if (!state.bookings.length) {
    wrap.innerHTML = '<p class="muted">Belum ada booking masuk.</p>';
    return;
  }
  for (const b of state.bookings) {
    const item = document.createElement("div");
    item.className = "list-item";
    const info = document.createElement("div");
    const dKey = new Date(Date.parse(b.slot_start_utc) + 7*3600*1000).toISOString().slice(0,10);
    const tStr = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(b.slot_start_utc));
    info.innerHTML = "<strong>" + b.code + " · " + b.name + "</strong> <span class='muted'>(" + b.email + ") · " + b.status + "</span><div class='muted'>" + b.topic + " · " + fmtDateWeek(dKey) + " · " + tStr + " WIB" + (b.notes ? " — " + b.notes : "") + "</div>";
    const actions = document.createElement("div");
    actions.className = "row";
    if (b.status !== "cancelled") {
      const cancel = document.createElement("button");
      cancel.type = "button"; cancel.className = "btn danger"; cancel.textContent = "Cancel";
      cancel.onclick = async () => {
        await fetch("/admin/api/bookings/" + b.code + "/cancel", { method: "POST" });
        await load();
      };
      actions.append(cancel);
    }
    item.append(info, actions);
    wrap.append(item);
  }
}

async function load() {
  const res = await fetch("/admin/api/state", { cache: "no-store" });
  if (!res.ok) return;
  state = await res.json();
  renderWeekly();
  renderBlocks();
  renderBookings();
  document.getElementById("gcal-status").textContent = state.config.gcalIcsConfigured
    ? "Terhubung: " + state.config.gcalIcsMasked
    : "Belum terhubung.";
  document.getElementById("host-feed").value = state.hostFeedUrl || "";
}

document.getElementById("copy-mon").onclick = () => {
  const mon = state.config.weekly["1"];
  for (const d of ["2","3","4","5"]) state.config.weekly[d] = { enabled: mon.enabled, slots: [...mon.slots] };
  renderWeekly();
};

document.getElementById("save-cfg").onclick = async () => {
  const status = document.getElementById("cfg-status");
  status.textContent = "Saving…";
  const payload = {
    weekly: state.config.weekly,
    durationMin: Number(document.getElementById("cfg-duration").value),
    minLeadHours: Number(document.getElementById("cfg-lead").value),
    lookaheadDays: Number(document.getElementById("cfg-lookahead").value),
    rateId: document.getElementById("cfg-rate-id").value,
    rateEn: document.getElementById("cfg-rate-en").value,
  };
  const res = await fetch("/admin/api/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  status.textContent = res.ok ? "Saved!" : "Failed";
  if (res.ok) await load();
};

document.getElementById("add-blk").onclick = async () => {
  const status = document.getElementById("blk-status");
  const from = document.getElementById("blk-from").value;
  if (!from) { status.textContent = "Pilih tanggal dulu"; return; }
  const blockType = document.getElementById("blk-type").value;
  const slots = document.getElementById("blk-slots").value.split(",").map(s => s.trim()).filter(Boolean);
  const res = await fetch("/admin/api/blocks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: document.getElementById("blk-to").value || from,
      blockType,
      slots,
      reason: document.getElementById("blk-reason").value.trim(),
    }),
  });
  status.textContent = res.ok ? "Added!" : "Invalid input";
  if (res.ok) {
    document.getElementById("blk-reason").value = "";
    await load();
  }
};

document.getElementById("save-gcal").onclick = async () => {
  const url = document.getElementById("gcal-url").value.trim();
  const status = document.getElementById("gcal-status");
  status.textContent = "Testing ICS…";
  const res = await fetch("/admin/api/gcal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
  const data = await res.json().catch(() => ({}));
  status.textContent = res.ok ? ("Saved! Detected " + (data.eventsCount ?? 0) + " events.") : ("Error: " + (data.error || "invalid"));
  if (res.ok) document.getElementById("gcal-url").value = "";
};

document.getElementById("clear-gcal").onclick = async () => {
  await fetch("/admin/api/gcal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "" }) });
  await load();
};

document.getElementById("copy-feed").onclick = async () => {
  const inp = document.getElementById("host-feed");
  try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand("copy"); }
};

load();
</script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request) });
    if (request.method === "GET" && pathname === "/") return Response.redirect("https://alvinmingguw.biz.id/#konsultasi", 302);
    if (request.method === "GET" && pathname === "/api/health") return jsonResponse(request, { ok: true, service: "studio-booking" });

    // Protected Admin UI & APIs
    if (pathname === "/admin" || pathname === "/admin/" || pathname.startsWith("/admin/api/")) {
      const admin = await requireAdmin(request, env);
      if (!admin) {
        if (pathname.startsWith("/admin/api/")) return jsonResponse(request, { error: "forbidden" }, 403, false);
        return new Response("Forbidden — Cloudflare Access required.", { status: 403 });
      }
      if (request.method === "GET" && (pathname === "/admin" || pathname === "/admin/")) {
        return new Response(renderAdminHtml(), {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
      if (request.method === "GET" && pathname === "/admin/api/state") {
        const [config, blockedDates, bookingsRes] = await Promise.all([
          loadDbConfig(env),
          loadBlockedDates(env),
          env.DB.prepare("SELECT code, topic, slot_start_utc, slot_end_utc, name, email, notes, timezone, status, created_at FROM bookings ORDER BY slot_start_utc DESC LIMIT 100").all(),
        ]);
        const safeConfig = {
          weekly: config.weekly,
          durationMin: config.durationMin,
          minLeadHours: config.minLeadHours,
          lookaheadDays: config.lookaheadDays,
          rateId: config.rateId,
          rateEn: config.rateEn,
          gcalIcsConfigured: Boolean(config.gcalIcsUrl),
          gcalIcsMasked: maskUrl(config.gcalIcsUrl),
        };
        const hostFeedUrl = env.HOST_FEED_KEY ? `${BOOKING_ORIGIN}/api/host/feed.ics?key=${encodeURIComponent(env.HOST_FEED_KEY)}` : "";
        return jsonResponse(request, { config: safeConfig, blockedDates, bookings: bookingsRes.results || [], hostFeedUrl }, 200, false);
      }
      if (request.method === "PUT" && pathname === "/admin/api/config") {
        let body;
        try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400, false); }
        const existing = await loadDbConfig(env);
        const next = normalizeConfig({ ...body, gcalIcsUrl: existing.gcalIcsUrl });
        await env.DB.prepare(
          `INSERT INTO schedule_config (id, weekly_json, duration_min, min_lead_hours, lookahead_days, rate_id, rate_en, gcal_ics_url, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             weekly_json=excluded.weekly_json, duration_min=excluded.duration_min, min_lead_hours=excluded.min_lead_hours,
             lookahead_days=excluded.lookahead_days, rate_id=excluded.rate_id, rate_en=excluded.rate_en, updated_at=excluded.updated_at`,
        ).bind(JSON.stringify(next.weekly), next.durationMin, next.minLeadHours, next.lookaheadDays, next.rateId, next.rateEn, next.gcalIcsUrl, new Date().toISOString()).run();
        return jsonResponse(request, { ok: true, config: next }, 200, false);
      }
      if (request.method === "POST" && pathname === "/admin/api/blocks") {
        let body;
        try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400, false); }
        const from = String(body?.from || "").trim();
        const to = String(body?.to || from).trim();
        const blockType = body?.blockType === "slots" ? "slots" : "all_day";
        const slots = Array.isArray(body?.slots) ? body.slots.map((s) => String(s).trim()).filter((s) => HHMM_RE.test(s)) : [];
        const reason = String(body?.reason || "").trim().slice(0, 80);
        const dates = expandDateRange(from, to);
        if (!dates.length || (blockType === "slots" && !slots.length)) {
          return jsonResponse(request, { error: "invalid_block" }, 400, false);
        }
        const nowIso = new Date().toISOString();
        const stmt = env.DB.prepare("INSERT INTO blocked_dates (date_wib, block_type, slots_json, reason, created_at) VALUES (?, ?, ?, ?, ?)");
        await env.DB.batch(dates.map((d) => stmt.bind(d, blockType, JSON.stringify(slots), reason, nowIso)));
        return jsonResponse(request, { ok: true, added: dates.length }, 201, false);
      }
      const delMatch = pathname.match(/^\/admin\/api\/blocks\/(\d+)$/);
      if (request.method === "DELETE" && delMatch) {
        await env.DB.prepare("DELETE FROM blocked_dates WHERE id = ?").bind(Number(delMatch[1])).run();
        return jsonResponse(request, { ok: true }, 200, false);
      }
      if (request.method === "POST" && pathname === "/admin/api/gcal") {
        let body;
        try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400, false); }
        const icsUrl = String(body?.url || "").trim();
        let eventsCount = 0;
        if (icsUrl) {
          if (!/^https:\/\//i.test(icsUrl)) return jsonResponse(request, { error: "https_required" }, 400, false);
          try {
            const r = await fetch(icsUrl);
            if (!r.ok) return jsonResponse(request, { error: "fetch_failed" }, 400, false);
            const text = await r.text();
            if (!text.includes("BEGIN:VCALENDAR")) return jsonResponse(request, { error: "invalid_ics" }, 400, false);
            eventsCount = parseIcsBusyRanges(text).length;
          } catch {
            return jsonResponse(request, { error: "fetch_failed" }, 400, false);
          }
        }
        const existing = await loadDbConfig(env);
        await env.DB.prepare(
          `INSERT INTO schedule_config (id, weekly_json, duration_min, min_lead_hours, lookahead_days, rate_id, rate_en, gcal_ics_url, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET gcal_ics_url=excluded.gcal_ics_url, updated_at=excluded.updated_at`,
        ).bind(JSON.stringify(existing.weekly), existing.durationMin, existing.minLeadHours, existing.lookaheadDays, existing.rateId, existing.rateEn, icsUrl, new Date().toISOString()).run();
        busyCache = { url: "", fetchedAt: 0, ranges: [] };
        return jsonResponse(request, { ok: true, connected: Boolean(icsUrl), eventsCount }, 200, false);
      }
      const adminCancel = pathname.match(/^\/admin\/api\/bookings\/(SM-[A-Z0-9]{6})\/cancel$/);
      if (request.method === "POST" && adminCancel) {
        await env.DB.prepare("UPDATE bookings SET status = 'cancelled' WHERE code = ?").bind(adminCancel[1]).run();
        return jsonResponse(request, { ok: true }, 200, false);
      }
      return jsonResponse(request, { error: "not_found" }, 404, false);
    }

    // Public endpoints
    if (request.method === "GET" && pathname === "/api/availability") {
      const [config, blockedDates, bookedStartSet] = await Promise.all([
        loadDbConfig(env),
        loadBlockedDates(env),
        getBookedStartSet(env),
      ]);
      const busyRanges = await fetchBusyRanges(env, config);
      const days = generateDaySlots({ config, blockedDates, bookedStartSet, busyRanges });
      return jsonResponse(request, {
        timezone: "Asia/Jakarta",
        durationMin: config.durationMin,
        rateLabel: { id: config.rateId, en: config.rateEn },
        topics: TOPICS,
        days,
      });
    }

    if (request.method === "POST" && pathname === "/api/bookings") {
      let body;
      try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400); }
      const parsed = validateBookingInput(body);
      if (!parsed.ok) return jsonResponse(request, { error: parsed.error }, 400);
      const { topic, startUtc, name, email, notes, timezone } = parsed.value;
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const ipHash = await sha256Hex(ip + ":studio-booking-rl");
      const cutoff = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
      await env.DB.prepare("DELETE FROM rate_limits WHERE created_at < ?").bind(cutoff).run();
      const countRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM rate_limits WHERE ip_hash = ? AND created_at >= ?").bind(ipHash, cutoff).first();
      if ((countRow?.cnt || 0) >= RATE_LIMIT_MAX) return jsonResponse(request, { error: "rate_limited" }, 429);

      const [config, blockedDates, bookedStartSet] = await Promise.all([
        loadDbConfig(env),
        loadBlockedDates(env),
        getBookedStartSet(env),
      ]);
      const busyRanges = await fetchBusyRanges(env, config);
      const validDays = generateDaySlots({ config, blockedDates, bookedStartSet, busyRanges });
      let matchedSlot = null;
      for (const day of validDays) {
        for (const s of day.slots) { if (s.startUtc === startUtc) { matchedSlot = s; break; } }
        if (matchedSlot) break;
      }
      if (!matchedSlot) return jsonResponse(request, { error: "invalid_slot" }, 400);
      if (!matchedSlot.available) return jsonResponse(request, { error: "slot_taken" }, 409);

      const code = randomCode();
      const manageToken = randomToken();
      const manageTokenHash = await sha256Hex(manageToken);
      const createdAt = new Date().toISOString();
      try {
        await env.DB.prepare("INSERT INTO bookings (code, topic, slot_start_utc, slot_end_utc, name, email, notes, timezone, status, manage_token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)")
          .bind(code, topic, matchedSlot.startUtc, matchedSlot.endUtc, name, email, notes, timezone, manageTokenHash, createdAt).run();
      } catch (err) {
        if (/UNIQUE/i.test(String(err))) return jsonResponse(request, { error: "slot_taken" }, 409);
        return jsonResponse(request, { error: "storage_error" }, 500);
      }
      await env.DB.prepare("INSERT INTO rate_limits (ip_hash, created_at) VALUES (?, ?)").bind(ipHash, createdAt).run();
      const topicLabel = TOPICS[topic].en;
      return jsonResponse(request, {
        code, topic, topicLabel, startUtc: matchedSlot.startUtc, endUtc: matchedSlot.endUtc, durationMin: config.durationMin, manageToken,
        googleCalendarUrl: buildGoogleCalendarUrl({ code, topicLabel, startUtc: matchedSlot.startUtc, endUtc: matchedSlot.endUtc, notes }),
        icsUrl: `${BOOKING_ORIGIN}/api/bookings/${code}/calendar.ics?token=${encodeURIComponent(manageToken)}`,
        whatsappUrl: buildWhatsappUrl({ code, topicLabel, startUtc: matchedSlot.startUtc, name }),
        mailtoUrl: buildMailtoUrl({ code, topicLabel, startUtc: matchedSlot.startUtc, name, notes }),
      }, 201);
    }

    const icsMatch = pathname.match(/^\/api\/bookings\/(SM-[A-Z0-9]{6})\/calendar\.ics$/);
    if (request.method === "GET" && icsMatch) {
      const code = icsMatch[1];
      const token = url.searchParams.get("token") || "";
      if (!token) return new Response("Missing token", { status: 401 });
      const row = await env.DB.prepare("SELECT * FROM bookings WHERE code = ?").bind(code).first();
      if (!row) return new Response("Not found", { status: 404 });
      if (!constantTimeEqual(await sha256Hex(token), row.manage_token_hash)) return new Response("Forbidden", { status: 403 });
      return new Response(buildBookingIcs({ code: row.code, topicLabel: TOPICS[row.topic]?.en || row.topic, startUtc: row.slot_start_utc, endUtc: row.slot_end_utc, name: row.name, email: row.email, notes: row.notes, createdAt: row.created_at }), {
        status: 200,
        headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="Studio-Mingguw-${code}.ics"`, "Cache-Control": "no-store", ...corsHeaders(request) },
      });
    }

    const cancelMatch = pathname.match(/^\/api\/bookings\/(SM-[A-Z0-9]{6})\/cancel$/);
    if (request.method === "POST" && cancelMatch) {
      const code = cancelMatch[1];
      let body;
      try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400); }
      const token = String(body?.token || "");
      if (!token) return jsonResponse(request, { error: "missing_token" }, 401);
      const row = await env.DB.prepare("SELECT code, status, manage_token_hash FROM bookings WHERE code = ?").bind(code).first();
      if (!row) return jsonResponse(request, { error: "not_found" }, 404);
      if (!constantTimeEqual(await sha256Hex(token), row.manage_token_hash)) return jsonResponse(request, { error: "forbidden" }, 403);
      await env.DB.prepare("UPDATE bookings SET status = 'cancelled' WHERE code = ?").bind(code).run();
      return jsonResponse(request, { ok: true, code, status: "cancelled" });
    }

    if (request.method === "GET" && pathname === "/api/host/feed.ics") {
      const key = url.searchParams.get("key") || "";
      if (!env.HOST_FEED_KEY || !constantTimeEqual(key, env.HOST_FEED_KEY)) return new Response("Forbidden", { status: 403 });
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const res = await env.DB.prepare("SELECT * FROM bookings WHERE status != 'cancelled' AND slot_start_utc >= ? ORDER BY slot_start_utc ASC").bind(since).all();
      return new Response(buildHostFeedIcs(res.results || []), { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
    }

    return jsonResponse(request, { error: "not_found" }, 404);
  },
};
