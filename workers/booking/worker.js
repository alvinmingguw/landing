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
  requireApproval: true,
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
  const requireApproval = src.requireApproval === undefined ? DEFAULT_CONFIG.requireApproval : Boolean(src.requireApproval);
  return { weekly, durationMin, minLeadHours, lookaheadDays, rateId, rateEn, gcalIcsUrl, requireApproval };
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
      `SUMMARY:${escapeIcsText(`${row.status === "pending" ? "[Pending]" : "[Booked]"} ${topicLabel} — ${row.name}`)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      `STATUS:${row.status === "cancelled" || row.status === "rejected" ? "CANCELLED" : "CONFIRMED"}`,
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
    requireApproval: row.require_approval === undefined ? true : Boolean(row.require_approval),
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
  const result = await env.DB.prepare("SELECT slot_start_utc FROM bookings WHERE status IN ('pending', 'confirmed') AND slot_start_utc >= ?").bind(since).all();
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
<meta name="theme-color" content="#fff9ed" />
<title>Studio Mingguw · Host Admin</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 50'%3E%3Ccircle fill='%23ff502d' cx='25' cy='25' r='24'/%3E%3Cpath d='M17 16v6m16-6v6M13 28Q25 43 37 28' stroke='black' stroke-width='4' stroke-linecap='round' fill='none'/%3E%3C/svg%3E" />
<script>
  try {
    var t = localStorage.getItem("sm-theme");
    if (t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
</script>
<style>
  :root{
    --paper:#fff9ed;
    --ink:#201d1b;
    --accent:#f54a29;
    --sub:#514d45;
    --rule:#cec7ba;
    --gold:#ffce54;
    --surface:#ffffff;
    --ok:#1e7f4f;
    --ok-bg:#e5f7ed;
    --danger:#c43b24;
    --danger-bg:#fdeae6;
    --shadow:4px 5px 0 var(--ink);
  }
  .dark{
    --paper:#1d1b19;
    --ink:#fff7e7;
    --accent:#ff6946;
    --sub:#c8bfad;
    --rule:#4e4841;
    --surface:#272421;
    --ok:#6de0a1;
    --ok-bg:#1c3326;
    --danger:#ff856f;
    --danger-bg:#3b201b;
    --shadow:4px 5px 0 #0d0c0b;
  }
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  html{scroll-behavior:smooth}
  body{
    margin:0;
    background:var(--paper);
    color:var(--ink);
    font:500 15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
    min-height:100vh;
  }
  a{color:inherit;text-decoration:none}
  button,input,select,textarea{font:inherit;color:inherit}
  .wrap{width:min(94%,1120px);margin:0 auto;padding:24px 0 88px;}

  /* Header */
  .topbar{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:16px;
    flex-wrap:wrap;
    padding-bottom:18px;
    border-bottom:2px solid var(--ink);
    margin-bottom:22px;
  }
  .brand-row{display:flex;align-items:center;gap:12px;}
  .brand-mark{width:38px;height:38px;flex:none;color:var(--accent);}
  .tag{
    font:700 11px/1.2 "Courier New",monospace;
    text-transform:uppercase;
    letter-spacing:.07em;
    color:var(--accent);
  }
  h1{font-size:clamp(22px,3.2vw,30px);letter-spacing:-.04em;line-height:1.08;margin:2px 0 0;font-weight:850;}
  h2{font-size:20px;letter-spacing:-.03em;margin:0;font-weight:800;}
  h3{font-size:16px;letter-spacing:-.02em;margin:0 0 6px;font-weight:750;}
  .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
  .host-pill{
    display:inline-flex;align-items:center;gap:7px;
    min-height:36px;padding:0 12px;border-radius:999px;
    border:1.5px solid var(--rule);
    background:var(--surface);
    font-size:12.5px;font-weight:700;
  }
  .dot-ok{width:8px;height:8px;border-radius:50%;background:var(--ok);display:inline-block;flex:none;}
  .dot-gold{width:8px;height:8px;border-radius:50%;background:#d49a00;display:inline-block;flex:none;}
  .dot-muted{width:8px;height:8px;border-radius:50%;background:var(--rule);display:inline-block;flex:none;}

  /* Buttons */
  .btn{
    display:inline-flex;align-items:center;justify-content:center;gap:6px;
    min-height:38px;padding:0 14px;border-radius:999px;
    border:1.8px solid var(--ink);
    background:var(--surface);color:var(--ink);
    font:700 13px/1 inherit;cursor:pointer;
    transition:transform .14s ease,background .14s ease,color .14s ease;
    white-space:nowrap;
  }
  .btn:hover:not(:disabled){background:var(--gold);color:#201d1b;transform:translateY(-1px);}
  .btn:focus-visible{outline:3px dashed var(--accent);outline-offset:2px;}
  .btn:disabled{opacity:.45;cursor:not-allowed;}
  .btn.primary{background:var(--ink);color:var(--paper);}
  .btn.primary:hover:not(:disabled){background:var(--accent);border-color:var(--accent);color:#fff;}
  .btn.danger{border-color:var(--danger);color:var(--danger);background:transparent;}
  .btn.danger:hover:not(:disabled){background:var(--danger);color:#fff;}
  .btn.sm{min-height:32px;padding:0 11px;font-size:12px;}

  /* KPI Strip */
  .kpis{
    display:grid;
    grid-template-columns:repeat(4,minmax(0,1fr));
    gap:14px;
    margin-bottom:22px;
  }
  .kpi{
    background:var(--surface);
    border:2px solid var(--ink);
    border-radius:18px;
    box-shadow:3px 4px 0 var(--ink);
    padding:15px 16px;
    display:grid;
    gap:4px;
  }
  .kpi-label{
    font:700 10.5px/1.2 "Courier New",monospace;
    text-transform:uppercase;
    letter-spacing:.06em;
    color:var(--sub);
  }
  .kpi-val{font-size:clamp(22px,2.8vw,28px);font-weight:850;letter-spacing:-.04em;line-height:1.1;}
  .kpi-sub{font-size:12.5px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

  /* Tabs */
  .tabs{
    display:flex;gap:8px;flex-wrap:wrap;
    margin-bottom:18px;
    padding-bottom:12px;
    border-bottom:1.5px dashed var(--rule);
  }
  .tab{
    display:inline-flex;align-items:center;gap:7px;
    min-height:40px;padding:0 15px;border-radius:999px;
    border:1.8px solid var(--ink);
    background:transparent;color:var(--ink);
    font:750 13.5px/1 inherit;cursor:pointer;
    transition:background .15s ease,color .15s ease;
  }
  .tab:hover{background:color-mix(in srgb,var(--gold) 35%,transparent);}
  .tab[aria-selected="true"]{background:var(--ink);color:var(--paper);}
  .tab-badge{
    display:inline-flex;align-items:center;justify-content:center;
    min-width:20px;height:20px;padding:0 6px;border-radius:999px;
    background:var(--gold);color:#201d1b;
    font:800 11px/1 "Courier New",monospace;
  }
  .tab[aria-selected="true"] .tab-badge{background:var(--gold);color:#201d1b;}

  /* Panels */
  .panel{
    background:var(--surface);
    border:2px solid var(--ink);
    border-radius:20px;
    box-shadow:var(--shadow);
    padding:clamp(18px,2.8vw,26px);
    margin-bottom:20px;
  }
  .panel[hidden]{display:none!important;}
  .panel-head{
    display:flex;align-items:center;justify-content:space-between;
    gap:12px;flex-wrap:wrap;
    margin-bottom:16px;
  }
  .muted{color:var(--sub);font-size:13.5px;}
  input,select,textarea{
    min-height:40px;padding:6px 12px;
    border:1.6px solid var(--ink);border-radius:10px;
    background:var(--paper);color:var(--ink);
  }
  input:focus-visible,select:focus-visible,textarea:focus-visible{
    outline:3px dashed var(--accent);outline-offset:2px;
  }

  /* Filter Bar & Booking Cards */
  .filter-bar{
    display:flex;align-items:center;justify-content:space-between;
    gap:10px;flex-wrap:wrap;margin-bottom:16px;
  }
  .segmented{display:inline-flex;gap:4px;padding:4px;border:1.6px solid var(--ink);border-radius:999px;background:var(--paper);}
  .seg-btn{
    min-height:30px;padding:0 12px;border-radius:999px;border:0;
    background:transparent;color:var(--ink);font:700 12.5px/1 inherit;cursor:pointer;
  }
  .seg-btn[aria-pressed="true"]{background:var(--ink);color:var(--paper);}
  .search-inp{min-width:210px;flex:0 1 260px;}
  .cards{display:grid;gap:12px;}
  .b-card{
    border:1.8px solid var(--ink);
    border-radius:16px;
    padding:15px 16px;
    background:var(--paper);
    display:grid;
    gap:10px;
  }
  .b-card.is-cancelled{opacity:.68;border-style:dashed;}
  .b-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
  .code-badge{
    font:800 12px/1 "Courier New",monospace;letter-spacing:.05em;
    padding:4px 8px;border-radius:8px;border:1.4px solid var(--ink);background:var(--surface);
  }
  .pill{
    display:inline-flex;align-items:center;gap:5px;
    padding:3px 9px;border-radius:999px;
    font:750 11px/1.2 "Courier New",monospace;text-transform:uppercase;letter-spacing:.04em;
    border:1.2px solid transparent;
  }
  .pill.ok{background:var(--ok-bg);color:var(--ok);border-color:var(--ok);}
  .pill.danger{background:var(--danger-bg);color:var(--danger);border-color:var(--danger);}
  .pill.gold{background:color-mix(in srgb,var(--gold) 50%,transparent);color:#201d1b;border-color:var(--ink);}
  .dark .pill.gold{color:var(--gold);background:color-mix(in srgb,var(--gold) 16%,transparent);border-color:var(--gold);}
  .pill.neutral{background:var(--surface);color:var(--sub);border-color:var(--rule);}
  .b-time{font-size:15.5px;font-weight:800;letter-spacing:-.02em;}
  .b-guest{font-size:14px;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;}
  .b-guest a{text-decoration:underline;text-underline-offset:3px;}
  .b-notes{
    padding:9px 12px;border-radius:10px;
    border-left:3px solid var(--accent);
    background:var(--surface);
    font-size:13.5px;color:var(--ink);
    white-space:pre-wrap;word-break:break-word;
  }
  .empty-state{
    border:1.8px dashed var(--rule);border-radius:16px;
    padding:30px 18px;text-align:center;
    display:grid;gap:10px;justify-items:center;
  }

  /* Weekly Schedule */
  .day-row{
    display:grid;
    grid-template-columns:150px 1fr auto;
    gap:12px;align-items:start;
    padding:14px 0;
    border-bottom:1px solid var(--rule);
    transition:opacity .15s ease;
  }
  .day-row.is-off{opacity:.58;}
  .switch-label{display:flex;align-items:center;gap:10px;font-weight:800;cursor:pointer;padding-top:4px;}
  .switch{
    appearance:none;-webkit-appearance:none;
    width:42px;height:24px;min-height:24px;padding:0;
    border-radius:999px;border:1.8px solid var(--ink);
    background:var(--paper);position:relative;cursor:pointer;flex:none;
    transition:background .16s ease;
  }
  .switch::after{
    content:"";position:absolute;top:2px;left:2px;
    width:16px;height:16px;border-radius:50%;
    background:var(--ink);transition:transform .16s ease;
  }
  .switch:checked{background:var(--ok);border-color:var(--ink);}
  .switch:checked::after{transform:translateX(18px);background:#fff;}
  .slot-col{display:grid;gap:8px;}
  .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
  .chip{
    display:inline-flex;align-items:center;gap:5px;
    padding:5px 10px;border-radius:999px;
    border:1.5px solid var(--ink);
    font:750 12.5px/1 "Courier New",monospace;
    background:var(--paper);
  }
  .chip button{
    border:0;background:none;color:var(--danger);font-weight:900;
    cursor:pointer;padding:0 2px;font-size:14px;line-height:1;
  }
  .quick-hours{display:flex;flex-wrap:wrap;gap:5px;align-items:center;}
  .q-btn{
    padding:3px 8px;border-radius:999px;
    border:1.2px dashed var(--rule);
    background:transparent;color:var(--sub);
    font:700 11px/1.2 "Courier New",monospace;cursor:pointer;
  }
  .q-btn:hover{border-color:var(--ink);color:var(--ink);background:color-mix(in srgb,var(--gold) 35%,transparent);}
  .settings-grid{
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(175px,1fr));
    gap:12px;margin:18px 0 12px;
  }
  .field{display:grid;gap:5px;font-size:12.5px;font-weight:750;}
  .save-bar{
    display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
    margin-top:16px;padding:12px 16px;
    border:2px solid var(--ink);border-radius:16px;
    background:var(--paper);box-shadow:3px 4px 0 var(--ink);
  }
  .save-bar.is-dirty{background:var(--gold);color:#201d1b;}

  /* Holiday Calendar */
  .blk-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:18px;align-items:start;margin-bottom:20px;}
  .cal-box{border:1.6px solid var(--ink);border-radius:16px;padding:14px;background:var(--paper);}
  .cal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-weight:800;font-size:14px;}
  .cal-nav{display:flex;align-items:center;gap:6px;}
  .cal-nav-btn{
    width:30px;height:30px;border-radius:999px;border:1.5px solid var(--ink);
    background:var(--surface);font-size:16px;font-weight:800;cursor:pointer;
    display:grid;place-items:center;
  }
  .cal-nav-btn:hover{background:var(--gold);color:#201d1b;}
  .cal-grid{display:grid;grid-template-columns:28px repeat(7,minmax(0,1fr));gap:4px;text-align:center;align-items:center;}
  .cal-dow{font:700 10.5px/1.6 "Courier New",monospace;color:var(--sub);text-transform:uppercase;}
  .cal-wk{font:700 10px/1 "Courier New",monospace;color:var(--sub);opacity:.75;}
  .cal-day{
    min-height:38px;border-radius:10px;border:1.3px solid transparent;
    background:transparent;font-size:13px;font-weight:700;cursor:pointer;
    position:relative;display:grid;place-items:center;
  }
  .cal-day:hover{border-color:var(--ink);background:color-mix(in srgb,var(--gold) 35%,transparent);}
  .cal-day.is-blocked{background:var(--danger-bg);color:var(--danger);border-color:var(--danger);}
  .cal-day.is-partial::after{
    content:"";position:absolute;bottom:4px;width:5px;height:5px;border-radius:50%;background:#d49a00;
  }
  .cal-day.is-selected{background:var(--ink);color:var(--paper);border-color:var(--ink);}
  .cal-day.is-inrange{background:color-mix(in srgb,var(--gold) 42%,transparent);color:var(--ink);}
  .slot-pickers{display:flex;flex-wrap:wrap;gap:6px;}
  .slot-pick{
    display:inline-flex;align-items:center;gap:6px;
    padding:6px 11px;border-radius:999px;border:1.5px solid var(--ink);
    background:var(--paper);font:700 12.5px/1 "Courier New",monospace;cursor:pointer;
  }
  .slot-pick[aria-pressed="true"]{background:var(--danger);color:#fff;border-color:var(--danger);}
  .blk-form{display:grid;gap:12px;border:1.6px solid var(--ink);border-radius:16px;padding:15px;background:var(--paper);}
  .blk-item{
    display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
    padding:12px 14px;border:1.5px solid var(--ink);border-radius:14px;background:var(--paper);
  }

  /* Google Calendar 2-Card Layout */
  .sync-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;}
  .sync-card{border:1.6px solid var(--ink);border-radius:16px;padding:18px;background:var(--paper);display:grid;gap:12px;align-content:start;}
  .steps-list{margin:0;padding-left:18px;font-size:13px;color:var(--sub);display:grid;gap:4px;}

  /* Toast */
  .toast{
    position:fixed;right:20px;bottom:20px;z-index:100;
    min-width:220px;max-width:90vw;
    padding:12px 16px;border-radius:14px;
    border:2px solid var(--ink);box-shadow:3px 4px 0 var(--ink);
    background:var(--ink);color:var(--paper);
    font-size:13.5px;font-weight:700;
    opacity:0;transform:translateY(10px);pointer-events:none;
    transition:opacity .18s ease,transform .18s ease;
  }
  .toast.is-open{opacity:1;transform:translateY(0);}
  .toast.is-error{background:var(--danger);color:#fff;}

  @media(max-width:860px){
    .kpis{grid-template-columns:repeat(2,minmax(0,1fr));}
    .blk-grid,.sync-grid{grid-template-columns:1fr;}
  }
  @media(max-width:680px){
    .day-row{grid-template-columns:1fr;gap:8px;}
    .search-inp{width:100%;flex:1 1 100%;}
  }
  @media(max-width:420px){
    .kpis{grid-template-columns:1fr;}
  }
  @media(prefers-reduced-motion:reduce){
    .btn,.tab,.switch,.switch::after,.toast{transition:none!important;}
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <div class="brand-row">
      <svg class="brand-mark" viewBox="-2 -2 55 55" aria-hidden="true">
        <path fill="currentColor" d="M25 9C29-6 42 0 37 12C50 3 55 20 42 22C58 24 51 40 39 34C46 47 31 52 27 40C26 56 9 50 15 37C2 47-5 30 9 28C-7 26-1 10 12 16C3 3 20-3 25 9Z"/>
        <path d="M20 18v5m10-5v5M16 28Q25 39 34 28" fill="none" stroke="#201d1b" stroke-width="3.4" stroke-linecap="round"/>
      </svg>
      <div>
        <div class="tag">Studio Mingguw · Host Admin</div>
        <h1>Booking &amp; Availability</h1>
      </div>
    </div>
    <div class="row">
      <span class="host-pill"><span class="dot-ok"></span><span id="host-email">alvin.mingguw@gmail.com</span></span>
      <button class="btn" id="theme-btn" type="button" aria-label="Toggle theme">Theme</button>
      <a class="btn" href="https://alvinmingguw.biz.id/#konsultasi" target="_blank" rel="noopener">Lihat Booking ↗</a>
      <a class="btn" href="/cdn-cgi/access/logout">Sign out</a>
    </div>
  </header>

  <section class="kpis" aria-label="Ringkasan">
    <div class="kpi" id="kpi-pending-card">
      <span class="kpi-label">Perlu Review</span>
      <span class="kpi-val" id="kpi-pending">0</span>
      <span class="kpi-sub" id="kpi-pending-sub">Pending approval</span>
    </div>
    <div class="kpi">
      <span class="kpi-label">Confirmed</span>
      <span class="kpi-val" id="kpi-active">0</span>
      <span class="kpi-sub" id="kpi-next">Belum ada sesi aktif</span>
    </div>
    <div class="kpi">
      <span class="kpi-label">Jadwal Mingguan</span>
      <span class="kpi-val" id="kpi-days">0 hari</span>
      <span class="kpi-sub" id="kpi-slots">0 slot/minggu</span>
    </div>
    <div class="kpi">
      <span class="kpi-label">Libur &amp; GCal</span>
      <span class="kpi-val" id="kpi-gcal">Belum</span>
      <span class="kpi-sub" id="kpi-blocks-sub">0 tanggal diblokir</span>
    </div>
  </section>

  <nav class="tabs" role="tablist" aria-label="Admin sections">
    <button class="tab" role="tab" id="tab-bookings" aria-selected="true" aria-controls="panel-bookings" data-tab="bookings" type="button">
      <span>Booking Masuk</span>
      <span class="tab-badge" id="badge-bookings">0</span>
    </button>
    <button class="tab" role="tab" id="tab-schedule" aria-selected="false" aria-controls="panel-schedule" data-tab="schedule" type="button">
      <span>Jadwal Mingguan</span>
      <span class="dot-gold" id="dot-dirty" hidden></span>
    </button>
    <button class="tab" role="tab" id="tab-holidays" aria-selected="false" aria-controls="panel-holidays" data-tab="holidays" type="button">
      <span>Tanggal Libur</span>
      <span class="tab-badge" id="badge-blocks">0</span>
    </button>
    <button class="tab" role="tab" id="tab-calendar" aria-selected="false" aria-controls="panel-calendar" data-tab="calendar" type="button">
      <span>Google Calendar Sync</span>
      <span class="dot-muted" id="dot-gcal"></span>
    </button>
  </nav>

  <!-- Panel 1: Booking Masuk -->
  <section class="panel" role="tabpanel" id="panel-bookings" aria-labelledby="tab-bookings">
    <div class="panel-head">
      <div>
        <h2>Booking Masuk</h2>
        <span class="muted">Terima, reject, tandai selesai, cari, urutkan, filter, atau export CSV.</span>
      </div>
      <div class="row">
        <button class="btn sm" id="export-csv" type="button">Export CSV</button>
        <button class="btn sm" id="refresh-btn" type="button">Refresh</button>
      </div>
    </div>
    <div class="filter-bar">
      <div class="segmented" role="group" aria-label="Filter status booking">
        <button type="button" class="seg-btn" data-bfilter="pending" aria-pressed="false">Pending</button>
        <button type="button" class="seg-btn" data-bfilter="upcoming" aria-pressed="true">Upcoming</button>
        <button type="button" class="seg-btn" data-bfilter="confirmed" aria-pressed="false">Confirmed</button>
        <button type="button" class="seg-btn" data-bfilter="completed" aria-pressed="false">Selesai</button>
        <button type="button" class="seg-btn" data-bfilter="closed" aria-pressed="false">Ditolak/Batal</button>
        <button type="button" class="seg-btn" data-bfilter="all" aria-pressed="false">Semua</button>
      </div>
    </div>
    <div class="filter-bar">
      <input id="booking-search" class="search-inp" type="search" placeholder="Cari nama, email, topik, catatan, atau SM-..." aria-label="Cari booking" style="flex:1 1 240px;" />
      <select id="booking-topic-filter" aria-label="Filter topik">
        <option value="all">Semua topik</option>
        <option value="it-cloud">IT &amp; Cloud</option>
        <option value="ai-rag">AI, RAG &amp; Automation</option>
        <option value="app-saas">App &amp; SaaS</option>
        <option value="audio-tech">Audio &amp; Broadcast Tech</option>
      </select>
      <select id="booking-sort" aria-label="Urutkan booking">
        <option value="slot_asc">Jadwal terdekat</option>
        <option value="slot_desc">Jadwal terjauh</option>
        <option value="created_desc">Terbaru masuk</option>
        <option value="name_asc">Nama A–Z</option>
      </select>
    </div>
    <div id="bookings-list" class="cards"></div>
  </section>

  <!-- Panel 2: Jadwal Mingguan -->
  <section class="panel" role="tabpanel" id="panel-schedule" aria-labelledby="tab-schedule" hidden>
    <div class="panel-head">
      <div>
        <h2>Jadwal Mingguan (WIB)</h2>
        <span class="muted">Atur hari aktif, slot jam, durasi, dan tarif yang langsung tampil di modal publik.</span>
      </div>
      <div class="row">
        <button class="btn sm" id="preset-mf" type="button">Sen–Jum Standar</button>
        <button class="btn sm" id="preset-ms" type="button">Sen–Sab Default</button>
        <button class="btn sm" id="copy-mon" type="button">Copy Senin → Sen–Jum</button>
      </div>
    </div>
    <div id="weekly-list"></div>
    <div class="settings-grid">
      <label class="field">Durasi sesi (menit)<select id="cfg-duration"><option value="30">30</option><option value="45">45</option><option value="60">60</option><option value="90">90</option></select></label>
      <label class="field">Min lead time (jam)<select id="cfg-lead"><option value="0">0 jam</option><option value="2">2 jam</option><option value="4">4 jam</option><option value="12">12 jam</option><option value="24">24 jam</option><option value="48">48 jam</option></select></label>
      <label class="field">Rentang lookahead (hari)<select id="cfg-lookahead"><option value="7">7 hari</option><option value="14">14 hari</option><option value="21">21 hari</option><option value="28">28 hari</option><option value="45">45 hari</option><option value="60">60 hari</option></select></label>
      <label class="field">Rate ID<input id="cfg-rate-id" type="text" maxlength="60" /></label>
      <label class="field">Rate EN<input id="cfg-rate-en" type="text" maxlength="60" /></label>
      <label class="field">Approval mode
        <span class="row" style="min-height:40px;">
          <input id="cfg-approval" type="checkbox" class="switch" role="switch" checked />
          <span id="cfg-approval-label" class="muted" style="font-weight:700;">Manual approval</span>
        </span>
      </label>
    </div>
    <div class="save-bar" id="save-bar">
      <span id="save-bar-text" style="font-weight:750;font-size:13.5px;">Semua perubahan sudah tersimpan.</span>
      <div class="row">
        <button class="btn sm" id="reset-cfg" type="button" disabled>Reset</button>
        <button class="btn primary" id="save-cfg" type="button">Save Jadwal</button>
      </div>
    </div>
  </section>

  <!-- Panel 3: Tanggal Libur & Blokir Jam -->
  <section class="panel" role="tabpanel" id="panel-holidays" aria-labelledby="tab-holidays" hidden>
    <div class="panel-head">
      <div>
        <h2>Tanggal Libur &amp; Blokir Jam</h2>
        <span class="muted">Pilih tanggal langsung di kalender untuk libur full-day atau blokir jam tertentu.</span>
      </div>
      <div class="row">
        <button class="btn sm" id="blk-today" type="button">Hari ini</button>
        <button class="btn sm" id="blk-tomorrow" type="button">Besok</button>
        <button class="btn sm" id="blk-weekend" type="button">Weekend ini</button>
      </div>
    </div>
    <div class="blk-grid">
      <div class="cal-box">
        <div class="cal-head">
          <div class="cal-nav">
            <button type="button" class="cal-nav-btn" id="cal-prev" aria-label="Bulan sebelumnya">‹</button>
            <span id="cal-month-label"></span>
            <button type="button" class="cal-nav-btn" id="cal-next" aria-label="Bulan berikutnya">›</button>
          </div>
          <span class="muted" style="font-size:11.5px;">Merah = Libur · Titik = Parsial</span>
        </div>
        <div class="cal-grid" id="cal-grid"></div>
      </div>

      <div class="blk-form">
        <div class="row" style="justify-content:space-between;">
          <strong style="font-size:14px;">Tambah Blokir</strong>
          <span class="pill gold" id="blk-selected-summary">Pilih tanggal</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <label class="field">Dari tanggal<input id="blk-from" type="date" /></label>
          <label class="field">Sampai tanggal<input id="blk-to" type="date" /></label>
        </div>
        <div class="field">
          <span>Mode blokir</span>
          <div class="segmented" style="width:fit-content;">
            <button type="button" class="seg-btn" id="mode-all" aria-pressed="true">Libur seharian</button>
            <button type="button" class="seg-btn" id="mode-slots" aria-pressed="false">Blokir jam tertentu</button>
          </div>
        </div>
        <div id="blk-slots-wrap" hidden class="field">
          <span>Pilih jam yang diblokir</span>
          <div class="slot-pickers" id="blk-slot-pickers"></div>
          <div class="row">
            <input id="blk-custom-time" type="time" style="min-height:34px;" />
            <button type="button" class="btn sm" id="blk-add-custom-time">+ Jam lain</button>
          </div>
        </div>
        <label class="field">Catatan (private)<input id="blk-reason" type="text" placeholder="Cuti, pelayanan, client shoot…" maxlength="80" /></label>
        <button class="btn primary" id="add-blk" type="button">+ Tambah Blokir</button>
      </div>
    </div>
    <h3>Daftar Libur &amp; Blokir Aktif</h3>
    <div id="blocks-list" class="cards"></div>
  </section>

  <!-- Panel 4: Google Calendar Sync -->
  <section class="panel" role="tabpanel" id="panel-calendar" aria-labelledby="tab-calendar" hidden>
    <div class="panel-head">
      <div>
        <h2>Google Calendar Sync</h2>
        <span class="muted">Hubungkan kalender kamu dua arah supaya jadwal tidak pernah bentrok.</span>
      </div>
    </div>
    <div class="sync-grid">
      <div class="sync-card">
        <div class="row" style="justify-content:space-between;">
          <h3>1. Inbound: Auto-block slot sibuk</h3>
          <span class="pill neutral" id="gcal-badge">Not connected</span>
        </div>
        <div class="muted" id="gcal-status">Belum terhubung.</div>
        <label class="field">
          Secret address in iCal format
          <input id="gcal-url" type="url" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" />
        </label>
        <div class="row">
          <button class="btn primary" id="save-gcal" type="button">Test &amp; Save</button>
          <button class="btn" id="clear-gcal" type="button">Disconnect</button>
        </div>
        <ol class="steps-list">
          <li>Buka Google Calendar → Settings → pilih kalender kamu.</li>
          <li>Scroll ke <strong>Integrate calendar</strong>.</li>
          <li>Salin <strong>Secret address in iCal format</strong> dan paste di atas.</li>
        </ol>
      </div>

      <div class="sync-card">
        <div class="row" style="justify-content:space-between;">
          <h3>2. Outbound: Host Feed ke Calendar</h3>
          <span class="pill ok" id="feed-badge">Ready</span>
        </div>
        <p class="muted" style="margin:0;">Subscribe URL ini agar setiap booking masuk otomatis muncul di Google Calendar kamu.</p>
        <label class="field">
          Host Feed URL (rahasia — jangan dibagikan)
          <input id="host-feed" type="text" readonly />
        </label>
        <div class="row">
          <button class="btn primary" id="copy-feed" type="button">Copy URL</button>
        </div>
        <ol class="steps-list">
          <li>Buka Google Calendar → klik <strong>+</strong> di samping <strong>Other calendars</strong>.</li>
          <li>Pilih <strong>From URL</strong>.</li>
          <li>Paste Host Feed URL lalu klik <strong>Add calendar</strong>.</li>
        </ol>
      </div>
    </div>
  </section>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script>
const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const QUICK_HOURS = ["09:00", "10:00", "13:00", "15:00", "17:00", "19:30", "20:30"];
const TABS = ["bookings", "schedule", "holidays", "calendar"];

let state = { config: null, savedConfigJson: "", blockedDates: [], bookings: [], hostFeedUrl: "", adminEmail: "", topics: {} };
let bookingFilter = "upcoming";
let bookingTopicFilter = "all";
let bookingSort = "slot_asc";
let bookingSearch = "";
let rejectFormCode = "";
let rejectReasonDraft = "";
let activeTab = "bookings";
let initialFilterChosen = false;
let blkMode = "all_day";
let blkSelectedSlots = new Set();
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let toastTimer = null;

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child !== undefined && child !== null && child !== false) node.append(child);
  }
  return node;
}

function showToast(msg, isError = false) {
  const node = document.getElementById("toast");
  node.textContent = msg;
  node.className = "toast is-open" + (isError ? " is-error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.className = "toast"; }, 3000);
}

function todayWibStr() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function addDaysStr(dateStr, offset) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function fmtDateWeek(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const wk = Math.floor((firstDow + d - 1) / 7) + 1;
  const label = new Intl.DateTimeFormat("id-ID", {
    weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return label + " (Minggu ke-" + wk + ")";
}

function fmtShortWib(isoUtc) {
  const dKey = new Date(Date.parse(isoUtc) + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const tStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(isoUtc));
  const [y, m, d] = dKey.split("-").map(Number);
  const label = new Intl.DateTimeFormat("id-ID", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return label + " · " + tStr + " WIB";
}

function toGcalUrl(b) {
  const toUtc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\\.\\d{3}Z$/, "Z");
  const topicLabel = state.topics?.[b.topic]?.en || b.topic;
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: "Studio Mingguw — " + topicLabel + " (" + b.code + ")",
    dates: toUtc(b.slot_start_utc) + "/" + toUtc(b.slot_end_utc),
    details: "Guest: " + b.name + " (" + b.email + ")\\nRef: " + b.code + (b.notes ? "\\nNotes: " + b.notes : ""),
    add: b.email,
  });
  return "https://calendar.google.com/calendar/render?" + p.toString();
}

function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  try { localStorage.setItem("sm-theme", dark ? "dark" : "light"); } catch (e) {}
  document.querySelector('meta[name="theme-color"]').content = dark ? "#1d1b19" : "#fff9ed";
}
document.getElementById("theme-btn").addEventListener("click", () => {
  setTheme(!document.documentElement.classList.contains("dark"));
});

function switchTab(name, updateHash = true) {
  if (!TABS.includes(name)) name = "bookings";
  activeTab = name;
  for (const t of TABS) {
    const btn = document.getElementById("tab-" + t);
    const panel = document.getElementById("panel-" + t);
    const selected = t === name;
    btn.setAttribute("aria-selected", String(selected));
    panel.hidden = !selected;
  }
  if (updateHash) history.replaceState(null, "", "#" + name);
}
for (const btn of document.querySelectorAll("[data-tab]")) {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
}
window.addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (TABS.includes(h)) switchTab(h, false);
});

function isDirty() {
  if (!state.config) return false;
  return JSON.stringify(currentConfigPayload()) !== state.savedConfigJson;
}

function currentConfigPayload() {
  return {
    weekly: state.config.weekly,
    durationMin: Number(document.getElementById("cfg-duration").value),
    minLeadHours: Number(document.getElementById("cfg-lead").value),
    lookaheadDays: Number(document.getElementById("cfg-lookahead").value),
    rateId: document.getElementById("cfg-rate-id").value,
    rateEn: document.getElementById("cfg-rate-en").value,
    requireApproval: document.getElementById("cfg-approval").checked,
  };
}

function syncDirtyUi() {
  const dirty = isDirty();
  const bar = document.getElementById("save-bar");
  const txt = document.getElementById("save-bar-text");
  const resetBtn = document.getElementById("reset-cfg");
  const dot = document.getElementById("dot-dirty");
  bar.classList.toggle("is-dirty", dirty);
  txt.textContent = dirty ? "Ada perubahan belum disimpan." : "Semua perubahan sudah tersimpan.";
  resetBtn.disabled = !dirty;
  dot.hidden = !dirty;
}

function renderKpis() {
  const nowMs = Date.now();
  const pendingList = state.bookings
    .filter((b) => b.status === "pending")
    .sort((a, b) => Date.parse(a.slot_start_utc) - Date.parse(b.slot_start_utc));
  const confirmedUpcoming = state.bookings
    .filter((b) => b.status === "confirmed" && Date.parse(b.slot_end_utc) >= nowMs)
    .sort((a, b) => Date.parse(a.slot_start_utc) - Date.parse(b.slot_start_utc));

  document.getElementById("kpi-pending").textContent = String(pendingList.length);
  document.getElementById("kpi-pending-sub").textContent = pendingList.length
    ? "Terdekat: " + fmtShortWib(pendingList[0].slot_start_utc)
    : "Tidak ada antrian";
  const pCard = document.getElementById("kpi-pending-card");
  pCard.style.background = pendingList.length ? "color-mix(in srgb,var(--gold) 28%,var(--surface))" : "";

  document.getElementById("kpi-active").textContent = String(confirmedUpcoming.length);
  document.getElementById("kpi-next").textContent = confirmedUpcoming.length
    ? fmtShortWib(confirmedUpcoming[0].slot_start_utc)
    : "Belum ada sesi aktif";
  document.getElementById("badge-bookings").textContent = String(pendingList.length + confirmedUpcoming.length);

  if (state.config) {
    let activeDays = 0;
    let totalSlots = 0;
    for (const d of DAY_ORDER) {
      const cfg = state.config.weekly[String(d)];
      if (cfg && cfg.enabled && cfg.slots.length) {
        activeDays++;
        totalSlots += cfg.slots.length;
      }
    }
    document.getElementById("kpi-days").textContent = activeDays + " hari";
    document.getElementById("kpi-slots").textContent = totalSlots + " slot/mgg · " + (state.config.requireApproval ? "Manual approval" : "Auto-confirm");
  }

  document.getElementById("badge-blocks").textContent = String(state.blockedDates.length);
  document.getElementById("kpi-blocks-sub").textContent = state.blockedDates.length + " tanggal diblokir";

  const synced = Boolean(state.config?.gcalIcsConfigured);
  document.getElementById("kpi-gcal").textContent = synced ? "Synced" : "Belum";
  document.getElementById("dot-gcal").className = synced ? "dot-ok" : "dot-muted";
}

function getFilteredBookings() {
  const nowMs = Date.now();
  const q = bookingSearch.trim().toLowerCase();
  let list = state.bookings.filter((b) => {
    const endMs = Date.parse(b.slot_end_utc);
    if (bookingFilter === "pending") return b.status === "pending";
    if (bookingFilter === "upcoming") return (b.status === "pending" || b.status === "confirmed") && endMs >= nowMs;
    if (bookingFilter === "confirmed") return b.status === "confirmed";
    if (bookingFilter === "completed") return b.status === "completed";
    if (bookingFilter === "closed") return b.status === "rejected" || b.status === "cancelled";
    return true;
  });
  if (bookingTopicFilter !== "all") {
    list = list.filter((b) => b.topic === bookingTopicFilter);
  }
  if (q) {
    list = list.filter((b) =>
      String(b.name || "").toLowerCase().includes(q) ||
      String(b.email || "").toLowerCase().includes(q) ||
      String(b.code || "").toLowerCase().includes(q) ||
      String(b.topic || "").toLowerCase().includes(q) ||
      String(b.notes || "").toLowerCase().includes(q) ||
      String(b.host_note || "").toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => {
    if (bookingSort === "slot_desc") return Date.parse(b.slot_start_utc) - Date.parse(a.slot_start_utc);
    if (bookingSort === "created_desc") return Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0);
    if (bookingSort === "name_asc") return String(a.name || "").localeCompare(String(b.name || ""));
    return Date.parse(a.slot_start_utc) - Date.parse(b.slot_start_utc);
  });
  return list;
}

async function updateBookingStatus(code, status, hostNote) {
  const payload = { status };
  if (hostNote !== undefined) payload.hostNote = hostNote;
  const res = await fetch("/admin/api/bookings/" + encodeURIComponent(code) + "/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (res.status === 409) {
    showToast("Slot sudah diambil booking lain.", true);
    return;
  }
  if (!res.ok) {
    showToast("Gagal mengubah status booking.", true);
    return;
  }
  rejectFormCode = "";
  rejectReasonDraft = "";
  const msgMap = {
    confirmed: "Booking " + code + " diterima (confirmed)!",
    rejected: "Booking " + code + " ditolak. Slot terbuka lagi.",
    completed: "Booking " + code + " ditandai selesai.",
    cancelled: "Booking " + code + " dibatalkan. Slot terbuka lagi.",
  };
  showToast(msgMap[status] || "Status diperbarui.");
  await load();
}

function buildGuestMailto(b) {
  const subject = "Studio Mingguw — " + b.code;
  let body = "Halo " + b.name + ",\\n\\n";
  if (b.status === "rejected" || b.status === "cancelled") {
    body += "Maaf untuk jadwal konsultasi " + b.code + " belum bisa saya terima" + (b.host_note ? " (" + b.host_note + ")" : "") + ".\\nSilakan pilih jadwal lain di https://alvinmingguw.biz.id/#konsultasi ya.";
  } else if (b.status === "confirmed") {
    body += "Booking konsultasi " + b.code + " sudah saya terima! Sampai ketemu di jadwalnya.";
  }
  return "mailto:" + b.email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}

function renderBookings() {
  const wrap = document.getElementById("bookings-list");
  wrap.replaceChildren();
  const list = getFilteredBookings();
  const q = bookingSearch.trim();

  if (!list.length) {
    wrap.append(el("div", { class: "empty-state" }, [
      el("strong", { text: q ? "Tidak ada booking yang cocok dengan pencarian." : "Belum ada booking di kategori ini." }),
      el("div", { class: "row" }, [
        el("button", { type: "button", class: "btn sm", text: "Atur Jadwal Mingguan →", onclick: () => switchTab("schedule") }),
        el("a", { class: "btn sm", href: "https://alvinmingguw.biz.id/#konsultasi", target: "_blank", rel: "noopener", text: "Buka Modal Booking ↗" }),
      ]),
    ]));
    return;
  }

  for (const b of list) {
    const dKey = new Date(Date.parse(b.slot_start_utc) + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const tStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(new Date(b.slot_start_utc));
    const topicLabel = state.topics?.[b.topic]?.id || b.topic;
    const isClosed = b.status === "cancelled" || b.status === "rejected";
    const statusCls = b.status === "confirmed" ? "ok" : b.status === "pending" ? "gold" : b.status === "completed" ? "neutral" : "danger";

    const actions = el("div", { class: "row" });
    if (b.status === "pending") {
      actions.append(
        el("button", {
          type: "button",
          class: "btn sm primary",
          style: "background:var(--ok);border-color:var(--ok);color:#fff;",
          text: "✓ Terima",
          onclick: () => updateBookingStatus(b.code, "confirmed"),
        }),
        el("button", {
          type: "button",
          class: "btn sm danger",
          text: "✕ Reject",
          onclick: () => { rejectFormCode = b.code; rejectReasonDraft = ""; renderBookings(); },
        }),
        el("a", { class: "btn sm", href: buildGuestMailto(b), text: "Email Guest" })
      );
    } else if (b.status === "confirmed") {
      actions.append(
        el("button", {
          type: "button",
          class: "btn sm primary",
          text: "✓ Selesai",
          onclick: () => updateBookingStatus(b.code, "completed"),
        }),
        el("a", { class: "btn sm", href: buildGuestMailto(b), text: "Email Guest" }),
        el("a", { class: "btn sm", href: toGcalUrl(b), target: "_blank", rel: "noopener", text: "Google Calendar ↗" }),
        el("button", {
          type: "button",
          class: "btn sm danger",
          text: "Cancel",
          onclick: () => { rejectFormCode = b.code; rejectReasonDraft = ""; renderBookings(); },
        })
      );
    } else {
      actions.append(
        el("a", { class: "btn sm", href: buildGuestMailto(b), text: "Email Guest" }),
        el("button", {
          type: "button",
          class: "btn sm",
          text: "Terima lagi",
          onclick: () => updateBookingStatus(b.code, "confirmed"),
        })
      );
    }

    let rejectBox = null;
    if (rejectFormCode === b.code) {
      const targetStatus = b.status === "pending" ? "rejected" : "cancelled";
      const inp = el("input", {
        type: "text",
        maxlength: "300",
        value: rejectReasonDraft,
        placeholder: targetStatus === "rejected" ? "Alasan ditolak (opsional, mis. bentrok jadwal)" : "Alasan cancel (opsional)",
        style: "flex:1 1 220px;min-height:34px;",
        oninput: (e) => { rejectReasonDraft = e.target.value; },
      });
      rejectBox = el("div", { class: "row", style: "padding:10px;border:1.5px dashed var(--danger);border-radius:12px;background:var(--danger-bg);" }, [
        inp,
        el("button", {
          type: "button",
          class: "btn sm danger",
          text: targetStatus === "rejected" ? "Konfirmasi Reject" : "Yakin cancel?",
          onclick: () => updateBookingStatus(b.code, targetStatus, inp.value.trim()),
        }),
        el("button", {
          type: "button",
          class: "btn sm",
          text: "Batal",
          onclick: () => { rejectFormCode = ""; rejectReasonDraft = ""; renderBookings(); },
        }),
      ]);
    }

    const card = el("article", { class: "b-card" + (isClosed ? " is-cancelled" : "") }, [
      el("div", { class: "b-top" }, [
        el("div", { class: "row" }, [
          el("span", { class: "code-badge", text: b.code }),
          el("span", { class: "pill " + statusCls, text: b.status }),
          el("span", { class: "pill gold", text: topicLabel }),
        ]),
        el("span", { class: "b-time", text: fmtDateWeek(dKey) + " · " + tStr + " WIB" }),
      ]),
      el("div", { class: "b-guest" }, [
        el("strong", { text: b.name }),
        el("a", { href: "mailto:" + b.email, text: b.email }),
        el("span", { class: "pill neutral", text: b.timezone || "Asia/Jakarta" }),
      ]),
      b.notes ? el("div", { class: "b-notes", text: b.notes }) : null,
      b.host_note ? el("div", { class: "b-notes", style: "border-left-color:var(--danger);", text: "Catatan host: " + b.host_note }) : null,
      actions,
      rejectBox,
    ]);
    wrap.append(card);
  }
}

for (const btn of document.querySelectorAll("[data-bfilter]")) {
  btn.addEventListener("click", () => {
    bookingFilter = btn.dataset.bfilter;
    for (const b of document.querySelectorAll("[data-bfilter]")) b.setAttribute("aria-pressed", String(b === btn));
    rejectFormCode = "";
    renderBookings();
  });
}
document.getElementById("booking-search").addEventListener("input", (e) => {
  bookingSearch = e.target.value;
  renderBookings();
});
document.getElementById("booking-topic-filter").addEventListener("change", (e) => {
  bookingTopicFilter = e.target.value;
  renderBookings();
});
document.getElementById("booking-sort").addEventListener("change", (e) => {
  bookingSort = e.target.value;
  renderBookings();
});
document.getElementById("export-csv").addEventListener("click", () => {
  const rows = getFilteredBookings();
  const esc = (v) => {
    let s = String(v ?? "");
    if (/^[=+\\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const header = ["code", "status", "topic", "slot_start_utc", "name", "email", "timezone", "notes", "host_note", "created_at"];
  const csv = [header.join(","), ...rows.map((r) => header.map((k) => esc(r[k])).join(","))].join("\\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "studio-mingguw-bookings.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showToast("CSV diunduh (" + rows.length + " baris).");
});

function renderWeekly() {
  const wrap = document.getElementById("weekly-list");
  wrap.replaceChildren();
  const cfg = state.config;
  if (!cfg) return;

  for (const d of DAY_ORDER) {
    const k = String(d);
    const dayCfg = cfg.weekly[k] || { enabled: false, slots: [] };

    const cb = el("input", {
      type: "checkbox",
      class: "switch",
      role: "switch",
      checked: dayCfg.enabled,
      onchange: () => { dayCfg.enabled = cb.checked; renderWeekly(); syncDirtyUi(); },
    });

    const toggle = el("label", { class: "switch-label" }, [
      cb,
      el("div", {}, [
        el("div", { text: DAY_NAMES[d] }),
        el("div", { class: "muted", style: "font-size:11.5px;font-weight:600;", text: dayCfg.enabled ? dayCfg.slots.length + " slot" : "Tutup" }),
      ]),
    ]);

    const chips = el("div", { class: "chips" });
    for (const s of dayCfg.slots) {
      chips.append(
        el("span", { class: "chip" }, [
          el("span", { text: s }),
          el("button", {
            type: "button",
            "aria-label": "Hapus slot " + s,
            text: "×",
            onclick: () => {
              dayCfg.slots = dayCfg.slots.filter((v) => v !== s);
              renderWeekly();
              syncDirtyUi();
            },
          }),
        ])
      );
    }
    if (!dayCfg.slots.length) chips.append(el("span", { class: "muted", text: "Belum ada slot jam" }));

    const quick = el("div", { class: "quick-hours" });
    for (const qh of QUICK_HOURS) {
      if (dayCfg.slots.includes(qh)) continue;
      quick.append(
        el("button", {
          type: "button",
          class: "q-btn",
          text: "+ " + qh,
          onclick: () => {
            dayCfg.slots = [...new Set([...dayCfg.slots, qh])].sort();
            dayCfg.enabled = true;
            renderWeekly();
            syncDirtyUi();
          },
        })
      );
    }

    const inp = el("input", { type: "time", value: "14:00", style: "min-height:34px;padding:4px 8px;" });
    const addBtn = el("button", {
      type: "button",
      class: "btn sm",
      text: "+ Jam",
      onclick: () => {
        if (!inp.value) return;
        dayCfg.slots = [...new Set([...dayCfg.slots, inp.value])].sort();
        dayCfg.enabled = true;
        renderWeekly();
        syncDirtyUi();
      },
    });

    const row = el("div", { class: "day-row" + (dayCfg.enabled ? "" : " is-off") }, [
      toggle,
      el("div", { class: "slot-col" }, [chips, quick]),
      el("div", { class: "row" }, [inp, addBtn]),
    ]);
    wrap.append(row);
  }
}

function hydrateConfigInputs() {
  const cfg = state.config;
  document.getElementById("cfg-duration").value = String(cfg.durationMin);
  document.getElementById("cfg-lead").value = String(cfg.minLeadHours);
  document.getElementById("cfg-lookahead").value = String(cfg.lookaheadDays);
  document.getElementById("cfg-rate-id").value = cfg.rateId;
  document.getElementById("cfg-rate-en").value = cfg.rateEn;
  const ap = document.getElementById("cfg-approval");
  ap.checked = Boolean(cfg.requireApproval);
  document.getElementById("cfg-approval-label").textContent = ap.checked ? "Manual approval" : "Auto-confirm";
}

for (const id of ["cfg-duration", "cfg-lead", "cfg-lookahead", "cfg-rate-id", "cfg-rate-en", "cfg-approval"]) {
  document.getElementById(id).addEventListener("input", () => {
    if (id === "cfg-approval") {
      document.getElementById("cfg-approval-label").textContent = document.getElementById("cfg-approval").checked ? "Manual approval" : "Auto-confirm";
    }
    syncDirtyUi();
  });
  document.getElementById(id).addEventListener("change", () => {
    if (id === "cfg-approval") {
      document.getElementById("cfg-approval-label").textContent = document.getElementById("cfg-approval").checked ? "Manual approval" : "Auto-confirm";
    }
    syncDirtyUi();
  });
}

document.getElementById("preset-mf").addEventListener("click", () => {
  for (const d of ["1","2","3","4","5"]) state.config.weekly[d] = { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] };
  state.config.weekly["6"] = { enabled: false, slots: [] };
  state.config.weekly["0"] = { enabled: false, slots: [] };
  renderWeekly(); syncDirtyUi();
});
document.getElementById("preset-ms").addEventListener("click", () => {
  for (const d of ["1","2","3","4","5"]) state.config.weekly[d] = { enabled: true, slots: ["10:00", "13:00", "15:00", "19:30"] };
  state.config.weekly["6"] = { enabled: true, slots: ["10:00", "13:00"] };
  state.config.weekly["0"] = { enabled: false, slots: [] };
  renderWeekly(); syncDirtyUi();
});
document.getElementById("copy-mon").addEventListener("click", () => {
  const mon = state.config.weekly["1"];
  for (const d of ["2","3","4","5"]) state.config.weekly[d] = { enabled: mon.enabled, slots: [...mon.slots] };
  renderWeekly(); syncDirtyUi();
  showToast("Jadwal Senin disalin ke Sel–Jum.");
});
document.getElementById("reset-cfg").addEventListener("click", () => {
  const orig = JSON.parse(state.savedConfigJson);
  state.config.weekly = orig.weekly;
  state.config.durationMin = orig.durationMin;
  state.config.minLeadHours = orig.minLeadHours;
  state.config.lookaheadDays = orig.lookaheadDays;
  state.config.rateId = orig.rateId;
  state.config.rateEn = orig.rateEn;
  hydrateConfigInputs();
  renderWeekly();
  syncDirtyUi();
});
document.getElementById("save-cfg").addEventListener("click", async () => {
  const btn = document.getElementById("save-cfg");
  btn.disabled = true;
  const payload = currentConfigPayload();
  const res = await fetch("/admin/api/config", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  btn.disabled = false;
  if (res.ok) { showToast("Jadwal mingguan tersimpan!"); await load(); }
  else showToast("Gagal menyimpan jadwal.", true);
});

/* Holiday Calendar & Block Form */
function syncBlkSummary() {
  const from = document.getElementById("blk-from").value;
  const to = document.getElementById("blk-to").value || from;
  const node = document.getElementById("blk-selected-summary");
  if (!from) { node.textContent = "Pilih tanggal"; return; }
  node.textContent = from === to ? fmtDateWeek(from) : from + " → " + to;
}

function renderSlotPickers() {
  const wrap = document.getElementById("blk-slot-pickers");
  wrap.replaceChildren();
  const from = document.getElementById("blk-from").value || todayWibStr();
  const dow = new Date(from + "T00:00:00Z").getUTCDay();
  const baseSlots = state.config?.weekly?.[String(dow)]?.slots || ["10:00", "13:00", "15:00", "19:30"];
  const allSlots = [...new Set([...baseSlots, ...blkSelectedSlots])].sort();
  for (const s of allSlots) {
    const active = blkSelectedSlots.has(s);
    wrap.append(el("button", {
      type: "button",
      class: "slot-pick",
      "aria-pressed": String(active),
      text: s,
      onclick: () => {
        if (blkSelectedSlots.has(s)) blkSelectedSlots.delete(s);
        else blkSelectedSlots.add(s);
        renderSlotPickers();
      },
    }));
  }
}

function setBlkMode(mode) {
  blkMode = mode;
  document.getElementById("mode-all").setAttribute("aria-pressed", String(mode === "all_day"));
  document.getElementById("mode-slots").setAttribute("aria-pressed", String(mode === "slots"));
  document.getElementById("blk-slots-wrap").hidden = mode !== "slots";
  if (mode === "slots") renderSlotPickers();
}
document.getElementById("mode-all").addEventListener("click", () => setBlkMode("all_day"));
document.getElementById("mode-slots").addEventListener("click", () => setBlkMode("slots"));
document.getElementById("blk-add-custom-time").addEventListener("click", () => {
  const v = document.getElementById("blk-custom-time").value;
  if (!v) return;
  blkSelectedSlots.add(v);
  renderSlotPickers();
});

function renderHolidayCalendar() {
  const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(calYear, calMonth, 1)));
  document.getElementById("cal-month-label").textContent = label;
  const grid = document.getElementById("cal-grid");
  grid.replaceChildren();
  for (const d of ["M", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]) {
    grid.append(el("span", { class: "cal-dow", text: d }));
  }

  const allDayMap = new Set();
  const partialMap = new Set();
  for (const b of state.blockedDates) {
    if (b.block_type === "all_day") allDayMap.add(b.date_wib);
    else partialMap.add(b.date_wib);
  }
  const from = document.getElementById("blk-from").value;
  const to = document.getElementById("blk-to").value || from;

  const first = new Date(Date.UTC(calYear, calMonth, 1));
  const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
  const leadBlanks = (first.getUTCDay() + 6) % 7;
  const totalCells = Math.ceil((leadBlanks + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    if (i % 7 === 0) grid.append(el("span", { class: "cal-wk", text: "M" + (Math.floor(i / 7) + 1) }));
    const num = i - leadBlanks + 1;
    if (num < 1 || num > daysInMonth) { grid.append(el("span")); continue; }
    const key = calYear + "-" + String(calMonth + 1).padStart(2, "0") + "-" + String(num).padStart(2, "0");
    let cls = "cal-day";
    if (allDayMap.has(key)) cls += " is-blocked";
    else if (partialMap.has(key)) cls += " is-partial";
    if (key === from || key === to) cls += " is-selected";
    else if (from && to && key > from && key < to) cls += " is-inrange";

    grid.append(el("button", {
      type: "button",
      class: cls,
      "aria-label": fmtDateWeek(key),
      text: String(num),
      onclick: () => {
        const curFrom = document.getElementById("blk-from").value;
        const curTo = document.getElementById("blk-to").value;
        if (!curFrom || curFrom !== curTo || key <= curFrom) {
          document.getElementById("blk-from").value = key;
          document.getElementById("blk-to").value = key;
        } else {
          document.getElementById("blk-to").value = key;
        }
        syncBlkSummary();
        renderSlotPickers();
        renderHolidayCalendar();
      },
    }));
  }
}

document.getElementById("cal-prev").addEventListener("click", () => {
  const d = new Date(Date.UTC(calYear, calMonth - 1, 1));
  calYear = d.getUTCFullYear(); calMonth = d.getUTCMonth();
  renderHolidayCalendar();
});
document.getElementById("cal-next").addEventListener("click", () => {
  const d = new Date(Date.UTC(calYear, calMonth + 1, 1));
  calYear = d.getUTCFullYear(); calMonth = d.getUTCMonth();
  renderHolidayCalendar();
});
for (const id of ["blk-from", "blk-to"]) {
  document.getElementById(id).addEventListener("change", () => {
    syncBlkSummary();
    renderSlotPickers();
    renderHolidayCalendar();
  });
}

document.getElementById("blk-today").addEventListener("click", () => {
  const t = todayWibStr();
  document.getElementById("blk-from").value = t;
  document.getElementById("blk-to").value = t;
  calYear = Number(t.slice(0,4)); calMonth = Number(t.slice(5,7)) - 1;
  syncBlkSummary(); renderSlotPickers(); renderHolidayCalendar();
});
document.getElementById("blk-tomorrow").addEventListener("click", () => {
  const t = addDaysStr(todayWibStr(), 1);
  document.getElementById("blk-from").value = t;
  document.getElementById("blk-to").value = t;
  calYear = Number(t.slice(0,4)); calMonth = Number(t.slice(5,7)) - 1;
  syncBlkSummary(); renderSlotPickers(); renderHolidayCalendar();
});
document.getElementById("blk-weekend").addEventListener("click", () => {
  const t = todayWibStr();
  const dow = new Date(t + "T00:00:00Z").getUTCDay();
  const satOffset = (6 - dow + 7) % 7;
  const sat = addDaysStr(t, satOffset);
  const sun = addDaysStr(sat, 1);
  document.getElementById("blk-from").value = sat;
  document.getElementById("blk-to").value = sun;
  calYear = Number(sat.slice(0,4)); calMonth = Number(sat.slice(5,7)) - 1;
  syncBlkSummary(); renderSlotPickers(); renderHolidayCalendar();
});

document.getElementById("add-blk").addEventListener("click", async () => {
  const from = document.getElementById("blk-from").value;
  if (!from) { showToast("Pilih tanggal dulu.", true); return; }
  const slots = blkMode === "slots" ? [...blkSelectedSlots].sort() : [];
  if (blkMode === "slots" && !slots.length) { showToast("Pilih minimal 1 jam yang diblokir.", true); return; }
  const res = await fetch("/admin/api/blocks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: document.getElementById("blk-to").value || from,
      blockType: blkMode,
      slots,
      reason: document.getElementById("blk-reason").value.trim(),
    }),
  });
  if (res.ok) {
    document.getElementById("blk-reason").value = "";
    blkSelectedSlots.clear();
    showToast("Tanggal blokir ditambahkan.");
    await load();
  } else {
    showToast("Gagal menambahkan blokir.", true);
  }
});

function renderBlocks() {
  const wrap = document.getElementById("blocks-list");
  wrap.replaceChildren();
  if (!state.blockedDates.length) {
    wrap.append(el("div", { class: "empty-state" }, [
      el("span", { class: "muted", text: "Belum ada tanggal libur atau blokir jam." }),
    ]));
    return;
  }
  for (const b of state.blockedDates) {
    let slotText = "Libur seharian";
    if (b.block_type === "slots") {
      try { slotText = "Blokir jam: " + JSON.parse(b.slots_json || "[]").join(", "); } catch { slotText = "Blokir jam"; }
    }
    const delBtn = el("button", {
      type: "button",
      class: "btn sm danger",
      text: "Hapus",
      onclick: async () => {
        const res = await fetch("/admin/api/blocks/" + encodeURIComponent(b.id), { method: "DELETE" });
        if (res.ok) { showToast("Blokir dihapus."); await load(); }
        else showToast("Gagal menghapus blokir.", true);
      },
    });
    wrap.append(el("div", { class: "blk-item" }, [
      el("div", {}, [
        el("div", { class: "row" }, [
          el("strong", { text: fmtDateWeek(b.date_wib) }),
          el("span", { class: "pill " + (b.block_type === "all_day" ? "danger" : "gold"), text: slotText }),
        ]),
        b.reason ? el("div", { class: "muted", style: "margin-top:4px;", text: b.reason }) : null,
      ]),
      delBtn,
    ]));
  }
}

/* Google Calendar Sync */
function renderGcal() {
  const synced = Boolean(state.config?.gcalIcsConfigured);
  const badge = document.getElementById("gcal-badge");
  badge.className = "pill " + (synced ? "ok" : "neutral");
  badge.textContent = synced ? "Connected" : "Not connected";
  document.getElementById("gcal-status").textContent = synced
    ? "Terhubung ke " + state.config.gcalIcsMasked
    : "Belum terhubung. Slot hanya dicek dari jadwal mingguan, libur, dan booking D1.";
  document.getElementById("host-feed").value = state.hostFeedUrl || "";
}

document.getElementById("save-gcal").addEventListener("click", async () => {
  const url = document.getElementById("gcal-url").value.trim();
  if (!url) { showToast("Paste Secret iCal URL dulu.", true); return; }
  const btn = document.getElementById("save-gcal");
  btn.disabled = true;
  const res = await fetch("/admin/api/gcal", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }),
  });
  btn.disabled = false;
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    document.getElementById("gcal-url").value = "";
    showToast("Terhubung! " + (data.eventsCount ?? 0) + " event terdeteksi.");
    await load();
  } else {
    showToast("Gagal sync: " + (data.error || "URL tidak valid"), true);
  }
});

document.getElementById("clear-gcal").addEventListener("click", async () => {
  const res = await fetch("/admin/api/gcal", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: "" }),
  });
  if (res.ok) { showToast("Google Calendar diputus."); await load(); }
});

document.getElementById("copy-feed").addEventListener("click", async () => {
  const inp = document.getElementById("host-feed");
  if (!inp.value) return;
  try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand("copy"); }
  showToast("Host Feed URL disalin!");
});

document.getElementById("refresh-btn").addEventListener("click", async () => {
  await load();
  showToast("Data diperbarui.");
});

async function load() {
  const res = await fetch("/admin/api/state", { cache: "no-store" });
  if (!res.ok) { showToast("Gagal memuat data admin.", true); return; }
  const data = await res.json();
  state = {
    ...data,
    savedConfigJson: JSON.stringify({
      weekly: data.config.weekly,
      durationMin: data.config.durationMin,
      minLeadHours: data.config.minLeadHours,
      lookaheadDays: data.config.lookaheadDays,
      rateId: data.config.rateId,
      rateEn: data.config.rateEn,
      requireApproval: Boolean(data.config.requireApproval),
    }),
  };
  if (!initialFilterChosen) {
    initialFilterChosen = true;
    if ((data.bookings || []).some((b) => b.status === "pending")) {
      bookingFilter = "pending";
      for (const b of document.querySelectorAll("[data-bfilter]")) b.setAttribute("aria-pressed", String(b.dataset.bfilter === "pending"));
    }
  }
  if (data.adminEmail) document.getElementById("host-email").textContent = data.adminEmail;
  hydrateConfigInputs();
  renderKpis();
  renderBookings();
  renderWeekly();
  renderBlocks();
  renderHolidayCalendar();
  renderGcal();
  syncDirtyUi();
}

const initHash = location.hash.slice(1);
if (TABS.includes(initHash)) switchTab(initHash, false);
const tStr = todayWibStr();
document.getElementById("blk-from").value = tStr;
document.getElementById("blk-to").value = tStr;
syncBlkSummary();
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
    if (request.method === "GET" && pathname === "/api/health") return jsonResponse(request, { ok: true, service: "studio-booking", version: "admin-v2" });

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
          env.DB.prepare("SELECT code, topic, slot_start_utc, slot_end_utc, name, email, notes, host_note, timezone, status, created_at FROM bookings ORDER BY slot_start_utc DESC LIMIT 200").all(),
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
          requireApproval: Boolean(config.requireApproval),
        };
        const hostFeedUrl = env.HOST_FEED_KEY ? `${BOOKING_ORIGIN}/api/host/feed.ics?key=${encodeURIComponent(env.HOST_FEED_KEY)}` : "";
        return jsonResponse(request, {
          adminEmail: admin.email || HOST_EMAIL,
          topics: TOPICS,
          config: safeConfig,
          blockedDates,
          bookings: bookingsRes.results || [],
          hostFeedUrl,
        }, 200, false);
      }
      if (request.method === "PUT" && pathname === "/admin/api/config") {
        let body;
        try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400, false); }
        const existing = await loadDbConfig(env);
        const next = normalizeConfig({ ...body, gcalIcsUrl: existing.gcalIcsUrl });
        await env.DB.prepare(
          `INSERT INTO schedule_config (id, weekly_json, duration_min, min_lead_hours, lookahead_days, rate_id, rate_en, gcal_ics_url, require_approval, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             weekly_json=excluded.weekly_json, duration_min=excluded.duration_min, min_lead_hours=excluded.min_lead_hours,
             lookahead_days=excluded.lookahead_days, rate_id=excluded.rate_id, rate_en=excluded.rate_en,
             require_approval=excluded.require_approval, updated_at=excluded.updated_at`,
        ).bind(JSON.stringify(next.weekly), next.durationMin, next.minLeadHours, next.lookaheadDays, next.rateId, next.rateEn, next.gcalIcsUrl, next.requireApproval ? 1 : 0, new Date().toISOString()).run();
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
      const adminStatus = pathname.match(/^\/admin\/api\/bookings\/(SM-[A-Z0-9]{6})\/status$/);
      if (request.method === "POST" && adminStatus) {
        let body;
        try { body = await request.json(); } catch { return jsonResponse(request, { error: "invalid_json" }, 400, false); }
        const allowed = new Set(["pending", "confirmed", "rejected", "completed", "cancelled"]);
        const nextStatus = String(body?.status || "").trim();
        if (!allowed.has(nextStatus)) return jsonResponse(request, { error: "invalid_status" }, 400, false);
        const hostNote = body?.hostNote === undefined ? null : String(body.hostNote).trim().slice(0, 300);
        try {
          await env.DB.prepare("UPDATE bookings SET status = ?, host_note = COALESCE(?, host_note) WHERE code = ?")
            .bind(nextStatus, hostNote, adminStatus[1]).run();
        } catch (err) {
          if (/UNIQUE/i.test(String(err))) return jsonResponse(request, { error: "slot_taken" }, 409, false);
          return jsonResponse(request, { error: "storage_error" }, 500, false);
        }
        return jsonResponse(request, { ok: true, code: adminStatus[1], status: nextStatus }, 200, false);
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
      const initialStatus = config.requireApproval ? "pending" : "confirmed";
      try {
        await env.DB.prepare("INSERT INTO bookings (code, topic, slot_start_utc, slot_end_utc, name, email, notes, timezone, status, manage_token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(code, topic, matchedSlot.startUtc, matchedSlot.endUtc, name, email, notes, timezone, initialStatus, manageTokenHash, createdAt).run();
      } catch (err) {
        if (/UNIQUE/i.test(String(err))) return jsonResponse(request, { error: "slot_taken" }, 409);
        return jsonResponse(request, { error: "storage_error" }, 500);
      }
      await env.DB.prepare("INSERT INTO rate_limits (ip_hash, created_at) VALUES (?, ?)").bind(ipHash, createdAt).run();
      const topicLabel = TOPICS[topic].en;
      return jsonResponse(request, {
        code, status: initialStatus, topic, topicLabel, startUtc: matchedSlot.startUtc, endUtc: matchedSlot.endUtc, durationMin: config.durationMin, manageToken,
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
      const res = await env.DB.prepare("SELECT * FROM bookings WHERE status IN ('pending', 'confirmed') AND slot_start_utc >= ? ORDER BY slot_start_utc ASC").bind(since).all();
      return new Response(buildHostFeedIcs(res.results || []), { status: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
    }

    return jsonResponse(request, { error: "not_found" }, 404);
  },
};
