const API_BASE = "https://booking.alvinmingguw.biz.id";
const ADMIN_URL = `${API_BASE}/admin`;
const HOST_EMAIL = "alvin.mingguw@gmail.com";
const HOST_WA = "6285777371049";

const DEFAULT_TOPICS = {
  "it-cloud": { id: "IT & Cloud", en: "IT & Cloud" },
  "ai-rag": { id: "AI, RAG & Automation", en: "AI, RAG & Automation" },
  "app-saas": { id: "App & SaaS", en: "App & SaaS" },
  "audio-tech": { id: "Audio & Broadcast Tech", en: "Audio & Broadcast Tech" },
};

const COPY = {
  id: {
    eyebrow: "Konsultasi · 60 menit · Online",
    hostLogin: "Host",
    title: "Book sesi bareng Alvin.",
    sub: "Mulai Rp 500.000/sesi · pilih jadwal yang cocok, langsung dapet invite Google Calendar.",
    step1: "1. Jadwal",
    step2: "2. Detail",
    step3: "3. Confirmed",
    pickTopic: "Topik",
    pickDate: "Pilih tanggal",
    pickTime: "Pilih jam",
    loading: "Cek jadwal terbaru…",
    noSlots: "Belum ada slot di tanggal ini.",
    booked: "Booked",
    continueBtn: "Lanjut isi detail →",
    backBtn: "← Ganti jadwal",
    nameLabel: "Nama",
    namePh: "Nama kamu",
    emailLabel: "Email",
    emailPh: "kamu@domain.com",
    notesLabel: "Brief singkat (opsional)",
    notesPh: "Ceritain dikit konteks atau masalah yang mau dibahas…",
    submitBtn: "Confirm booking",
    submitting: "Booking…",
    confirmedTag: "BOOKED",
    pendingTag: "MENUNGGU KONFIRMASI",
    pendingNote: "Request kamu masuk! Alvin akan review & konfirmasi segera.",
    confirmedTitle: "Jadwal kamu aman!",
    refLabel: "Booking ref",
    topicLabel: "Topik",
    timeLabel: "Waktu",
    guestLabel: "Guest",
    addGcal: "Add to Google Calendar",
    downloadIcs: "Download .ics",
    sendWa: "Chat WhatsApp",
    cancelBtn: "Cancel booking",
    cancelling: "Membatalkan…",
    cancelledMsg: "Booking dibatalkan. Slot sudah terbuka lagi.",
    bookAnother: "Book jadwal lain",
    closeLabel: "Tutup",
    fallbackTitle: "Jadwal live belum kebuka",
    fallbackDesc: "Tenang — langsung book via Google Calendar, WhatsApp, atau Email di bawah.",
    errSlotTaken: "Slot barusan keambil orang lain. Pilih jam lain ya.",
    errName: "Isi nama minimal 2 karakter.",
    errEmail: "Format email belum valid.",
    errRate: "Terlalu banyak percobaan. Coba lagi nanti atau chat WhatsApp.",
    errGeneric: "Gagal booking. Coba lagi atau hubungi via WhatsApp.",
  },
  en: {
    eyebrow: "Consultation · 60 min · Online",
    hostLogin: "Host",
    title: "Book a session with Alvin.",
    sub: "From Rp 500,000/session · pick a slot and get an instant Google Calendar invite.",
    step1: "1. Schedule",
    step2: "2. Details",
    step3: "3. Confirmed",
    pickTopic: "Topic",
    pickDate: "Pick a date",
    pickTime: "Pick a time",
    loading: "Loading availability…",
    noSlots: "No open slots on this date.",
    booked: "Booked",
    continueBtn: "Continue →",
    backBtn: "← Change time",
    nameLabel: "Name",
    namePh: "Your name",
    emailLabel: "Email",
    emailPh: "you@domain.com",
    notesLabel: "Short brief (optional)",
    notesPh: "What would you like to discuss?",
    submitBtn: "Confirm booking",
    submitting: "Booking…",
    confirmedTag: "BOOKED",
    pendingTag: "PENDING APPROVAL",
    pendingNote: "Your request is in! Alvin will review and confirm shortly.",
    confirmedTitle: "You’re booked!",
    refLabel: "Booking ref",
    topicLabel: "Topic",
    timeLabel: "Time",
    guestLabel: "Guest",
    addGcal: "Add to Google Calendar",
    downloadIcs: "Download .ics",
    sendWa: "Confirm on WhatsApp",
    cancelBtn: "Cancel booking",
    cancelling: "Cancelling…",
    cancelledMsg: "Booking cancelled. The slot is open again.",
    bookAnother: "Book another slot",
    closeLabel: "Close",
    fallbackTitle: "Live calendar unavailable",
    fallbackDesc: "No worries — reach out directly via Google Calendar, WhatsApp, or Email below.",
    errSlotTaken: "That slot was just taken. Please pick another time.",
    errName: "Please enter at least 2 characters for your name.",
    errEmail: "Please enter a valid email address.",
    errRate: "Too many attempts. Please try again later or message WhatsApp.",
    errGeneric: "Booking failed. Please try again or reach out on WhatsApp.",
  },
};

export function getLang() {
  return typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "id";
}

export function formatLocalTime(startUtc, userTz) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: userTz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(startUtc));
  } catch {
    return "";
  }
}

export function getWeekOfMonth(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const firstDow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  return Math.floor((firstDow + d - 1) / 7) + 1;
}

export function formatDayHeader(dateStr, lang) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const wk = getWeekOfMonth(dateStr);
  const dayDate = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", {
    weekday: lang === "en" ? "short" : "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  const weekBadge = lang === "en" ? `Week ${wk}` : `Minggu ke-${wk}`;
  return { dayDate, weekBadge, week: wk, combined: `${dayDate} (${weekBadge})` };
}

export function formatDateLong(startUtc, lang) {
  const shifted = new Date(Date.parse(startUtc) + 7 * 60 * 60 * 1000);
  const dateStr = shifted.toISOString().slice(0, 10);
  const timeStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(startUtc));
  const { combined } = formatDayHeader(dateStr, lang);
  return `${combined} · ${timeStr} WIB`;
}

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
    if (child) node.append(child);
  }
  return node;
}

function buildFallbackLinks(topicLabel, lang) {
  const waText = lang === "en"
    ? `Hi Alvin, I'd like to book a ${topicLabel} consultation session.`
    : `Halo Alvin, saya mau book sesi konsultasi ${topicLabel}.`;
  return {
    gcal: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Studio Mingguw — ${topicLabel}`)}&add=${encodeURIComponent(HOST_EMAIL)}`,
    wa: `https://wa.me/${HOST_WA}?text=${encodeURIComponent(waText)}`,
    mailto: `mailto:${HOST_EMAIL}?subject=${encodeURIComponent(`Consultation — ${topicLabel}`)}`,
  };
}

function initBooking() {
  if (typeof document === "undefined") return;
  const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
  let dialog = null;
  let state = {
    step: 1,
    topic: "it-cloud",
    topics: DEFAULT_TOPICS,
    durationMin: 60,
    rateLabel: null,
    days: [],
    selectedDate: null,
    selectedSlot: null,
    viewYear: null,
    viewMonth: null,
    loading: false,
    failed: false,
    submitting: false,
    error: "",
    confirmed: null,
    cancelled: false,
  };

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = el("dialog", { id: "booking-modal", class: "bk-dialog", "aria-labelledby": "bk-title" });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    return dialog;
  }

  async function loadAvailability() {
    state.loading = true;
    state.failed = false;
    state.error = "";
    render();
    try {
      const res = await fetch(`${API_BASE}/api/availability`, {
        cache: "no-store",
        credentials: "omit",
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.topics = data.topics || DEFAULT_TOPICS;
      state.durationMin = Number(data.durationMin) || 60;
      state.rateLabel = data.rateLabel || null;
      state.days = Array.isArray(data.days) ? data.days : [];
      if (!state.selectedDate || !state.days.some((d) => d.date === state.selectedDate)) {
        const firstOpen = state.days.find((d) => d.slots.some((s) => s.available)) || state.days[0];
        state.selectedDate = firstOpen ? firstOpen.date : null;
      }
      if (state.selectedDate) {
        const [sy, sm] = state.selectedDate.split("-").map(Number);
        state.viewYear = sy;
        state.viewMonth = sm - 1;
      }
    } catch {
      state.failed = true;
    } finally {
      state.loading = false;
      render();
    }
  }

  function render() {
    const dlg = ensureDialog();
    const lang = getLang();
    const t = COPY[lang];
    const topics = state.topics;
    const topicLabel = topics[state.topic]?.[lang] || topics[state.topic]?.en || state.topic;

    const closeBtn = el("button", {
      type: "button",
      class: "round bk-close",
      "aria-label": t.closeLabel,
      text: "×",
      onclick: () => dlg.close(),
    });

    const eyebrowText = lang === "en"
      ? `Consultation · ${state.durationMin} min · Online`
      : `Konsultasi · ${state.durationMin} menit · Online`;
    const rateText = state.rateLabel?.[lang] || (lang === "en" ? "From Rp 500,000/session" : "Mulai Rp 500.000/sesi");
    const subText = lang === "en"
      ? `${rateText} · pick a slot and get an instant Google Calendar invite.`
      : `${rateText} · pilih jadwal yang cocok, langsung dapet invite Google Calendar.`;

    const lockSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    lockSvg.setAttribute("viewBox", "0 0 24 24");
    lockSvg.setAttribute("fill", "none");
    lockSvg.setAttribute("stroke", "currentColor");
    lockSvg.setAttribute("stroke-width", "2.2");
    lockSvg.setAttribute("stroke-linecap", "round");
    lockSvg.setAttribute("stroke-linejoin", "round");
    lockSvg.setAttribute("aria-hidden", "true");
    const lockRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    lockRect.setAttribute("x", "4");
    lockRect.setAttribute("y", "11");
    lockRect.setAttribute("width", "16");
    lockRect.setAttribute("height", "10");
    lockRect.setAttribute("rx", "2");
    const lockPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    lockPath.setAttribute("d", "M8 11V7a4 4 0 0 1 8 0v4");
    lockSvg.append(lockRect, lockPath);

    const hostLink = el("a", {
      class: "bk-host-link",
      href: ADMIN_URL,
      target: "_blank",
      rel: "noopener",
      "aria-label": "Host Admin Login",
    }, [lockSvg, el("span", { text: t.hostLogin })]);

    const head = el("div", { class: "bk-head" }, [
      el("div", { class: "bk-eyebrow-row" }, [
        el("div", { class: "bk-eyebrow", text: eyebrowText }),
        hostLink,
      ]),
      el("h3", { id: "bk-title", text: t.title }),
      el("p", { class: "bk-sub", text: subText }),
    ]);

    const steps = el("div", { class: "bk-steps", role: "list" }, [
      el("span", { class: "bk-step", "aria-current": state.step === 1 ? "step" : undefined, text: t.step1 }),
      el("span", { class: "bk-step", "aria-current": state.step === 2 ? "step" : undefined, text: t.step2 }),
      el("span", { class: "bk-step", "aria-current": state.step === 3 ? "step" : undefined, text: t.step3 }),
    ]);

    const bodyNodes = [];

    if (state.step === 1) {
      const topicRow = el("div", { class: "bk-topics", role: "group", "aria-label": t.pickTopic });
      for (const [key, labels] of Object.entries(topics)) {
        topicRow.append(
          el("button", {
            type: "button",
            class: "bk-topic",
            "aria-pressed": String(state.topic === key),
            text: labels[lang] || labels.en,
            onclick: () => {
              state.topic = key;
              render();
            },
          }),
        );
      }
      bodyNodes.push(topicRow);

      if (state.loading) {
        bodyNodes.push(el("div", { class: "bk-panel bk-empty", role:"status" }, [el("span",{text:t.loading}),el("div",{class:"bk-loading-skeleton","aria-hidden":"true"},Array.from({length:3},()=>el("span")))]));
      } else if (state.failed) {
        const fb = buildFallbackLinks(topicLabel, lang);
        bodyNodes.push(
          el("div", { class: "bk-fallback" }, [
            el("strong", { text: t.fallbackTitle }),
            el("p", { class: "bk-sub", text: t.fallbackDesc }),
            el("div", { class: "bk-ticket-actions" }, [
              el("a", { class: "btn-sm primary", href: fb.gcal, target: "_blank", rel: "noopener", text: t.addGcal }),
              el("a", { class: "btn-sm", href: fb.wa, target: "_blank", rel: "noopener", text: t.sendWa }),
              el("a", { class: "btn-sm", href: fb.mailto, text: "Email" }),
            ]),
          ]),
        );
      } else {
        const dayMap = new Map(state.days.map((d) => [d.date, d]));
        const firstDate = state.days[0]?.date;
        const lastDate = state.days[state.days.length - 1]?.date;
        const minYM = firstDate ? Number(firstDate.slice(0, 4)) * 12 + (Number(firstDate.slice(5, 7)) - 1) : 0;
        const maxYM = lastDate ? Number(lastDate.slice(0, 4)) * 12 + (Number(lastDate.slice(5, 7)) - 1) : 0;
        let viewY = state.viewYear ?? (firstDate ? Number(firstDate.slice(0, 4)) : 2026);
        let viewM = state.viewMonth ?? (firstDate ? Number(firstDate.slice(5, 7)) - 1 : 11);
        const curYM = viewY * 12 + viewM;

        const monthLabel = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "id-ID", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(viewY, viewM, 1)));

        const prevBtn = el("button", {
          type: "button",
          class: "bk-nav-btn",
          disabled: !firstDate || curYM <= minYM,
          "aria-label": lang === "en" ? "Previous month" : "Bulan sebelumnya",
          text: "‹",
          onclick: () => {
            const d = new Date(Date.UTC(viewY, viewM - 1, 1));
            state.viewYear = d.getUTCFullYear();
            state.viewMonth = d.getUTCMonth();
            render();
          },
        });
        const nextBtn = el("button", {
          type: "button",
          class: "bk-nav-btn",
          disabled: !lastDate || curYM >= maxYM,
          "aria-label": lang === "en" ? "Next month" : "Bulan berikutnya",
          text: "›",
          onclick: () => {
            const d = new Date(Date.UTC(viewY, viewM + 1, 1));
            state.viewYear = d.getUTCFullYear();
            state.viewMonth = d.getUTCMonth();
            render();
          },
        });

        const calGrid = el("div", { class: "bk-cal-grid" });
        const dows = lang === "en"
          ? ["W", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          : ["M", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
        for (const d of dows) calGrid.append(el("span", { class: "bk-dow", text: d }));

        const firstOfMonth = new Date(Date.UTC(viewY, viewM, 1));
        const daysInMonth = new Date(Date.UTC(viewY, viewM + 1, 0)).getUTCDate();
        const leadBlanks = (firstOfMonth.getUTCDay() + 6) % 7; // Mon=0..Sun=6
        const totalCells = Math.ceil((leadBlanks + daysInMonth) / 7) * 7;
        const wkPrefix = lang === "en" ? "W" : "M";

        for (let idx = 0; idx < totalCells; idx++) {
          if (idx % 7 === 0) {
            calGrid.append(el("span", { class: "bk-wk", text: `${wkPrefix}${Math.floor(idx / 7) + 1}` }));
          }
          const dayNum = idx - leadBlanks + 1;
          if (dayNum < 1 || dayNum > daysInMonth) {
            calGrid.append(el("span"));
            continue;
          }
          const key = `${viewY}-${String(viewM + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
          const dayData = dayMap.get(key);
          const openCount = dayData ? dayData.slots.filter((s) => s.available).length : 0;
          const info = formatDayHeader(key, lang);
          calGrid.append(
            el("button", {
              type: "button",
              class: openCount > 0 ? "bk-day has-slots" : "bk-day",
              disabled: openCount === 0,
              "aria-pressed": String(state.selectedDate === key),
              "aria-label": `${info.combined} (${openCount})`,
              text: String(dayNum),
              onclick: () => {
                state.selectedDate = key;
                state.selectedSlot = null;
                state.error = "";
                render();
              },
            }),
          );
        }

        const calPanel = el("div", { class: "bk-panel" }, [
          el("div", { class: "bk-cal-head" }, [
            el("div", { class: "bk-month-nav" }, [prevBtn, el("span", { text: monthLabel }), nextBtn]),
            el("span", { class: "bk-sub", text: "WIB" }),
          ]),
          calGrid,
        ]);

        const activeDay = state.selectedDate ? dayMap.get(state.selectedDate) : null;
        const activeInfo = state.selectedDate ? formatDayHeader(state.selectedDate, lang) : null;
        const slotList = el("div", { class: "bk-slots-list" });
        if (activeDay && activeDay.slots.length) {
          for (const slot of activeDay.slots) {
            const localStr = userTz !== "Asia/Jakarta" ? formatLocalTime(slot.startUtc, userTz) : "";
            slotList.append(
              el("button", {
                type: "button",
                class: "bk-slot",
                disabled: !slot.available,
                "aria-pressed": String(state.selectedSlot?.startUtc === slot.startUtc),
                onclick: () => {
                  state.selectedSlot = slot;
                  state.error = "";
                  render();
                },
              }, [
                el("span", { text: `${slot.wibTime} WIB` }),
                el("small", {
                  text: !slot.available ? t.booked : localStr ? `${localStr} local` : `${state.durationMin}m`,
                }),
              ]),
            );
          }
        } else {
          slotList.append(el("p", { class: "bk-empty", text: t.noSlots }));
        }

        const slotsPanel = el("div", { class: "bk-panel" }, [
          el("div", { class: "bk-slots-head" }, [
            el("p", { class: "bk-slots-title", text: activeInfo ? activeInfo.dayDate : t.pickTime }),
            activeInfo ? el("span", { class: "bk-wk-badge", text: activeInfo.weekBadge }) : null,
          ]),
          slotList,
          el("p", { class: "bk-tz", text: userTz !== "Asia/Jakarta" ? `Timezone: ${userTz}` : "Asia/Jakarta (WIB)" }),
        ]);

        bodyNodes.push(el("div", { class: "bk-grid" }, [calPanel, slotsPanel]));
        if (state.error) bodyNodes.push(el("p", { class: "bk-error", role: "alert", text: state.error }));
        bodyNodes.push(
          el("div", { class: "bk-footer" }, [
            el("span", {
              class: "bk-sub",
              text: state.selectedSlot && activeInfo ? `${topicLabel} · ${activeInfo.combined} · ${state.selectedSlot.wibTime} WIB` : "",
            }),
            el("button", {
              type: "button",
              class: "btn-sm primary",
              disabled: !state.selectedSlot,
              text: t.continueBtn,
              onclick: () => {
                if (!state.selectedSlot) return;
                state.step = 2;
                state.error = "";
                render();
              },
            }),
          ]),
        );
      }
    } else if (state.step === 2) {
      const nameInput = el("input", { id: "bk-name", name: "name", type: "text", required: true, minlength: "2", maxlength: "80", placeholder: t.namePh, autocomplete: "name" });
      const emailInput = el("input", { id: "bk-email", name: "email", type: "email", required: true, maxlength: "120", placeholder: t.emailPh, autocomplete: "email" });
      const notesInput = el("textarea", { id: "bk-notes", name: "notes", maxlength: "600", placeholder: t.notesPh });
      const hpInput = el("input", { class: "bk-hp", name: "website", type: "text", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });

      const form = el("form", {
        class: "bk-form",
        onsubmit: async (ev) => {
          ev.preventDefault();
          const name = nameInput.value.trim();
          const email = emailInput.value.trim();
          if (name.length < 2) {
            state.error = t.errName;
            render();
            return;
          }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            state.error = t.errEmail;
            render();
            return;
          }
          state.submitting = true;
          state.error = "";
          render();
          try {
            const res = await fetch(`${API_BASE}/api/bookings`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "omit",
              body: JSON.stringify({
                topic: state.topic,
                startUtc: state.selectedSlot.startUtc,
                name,
                email,
                notes: notesInput.value.trim(),
                timezone: userTz,
                website: hpInput.value,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 409) {
              state.error = t.errSlotTaken;
              state.step = 1;
              state.selectedSlot = null;
              await loadAvailability();
              return;
            }
            if (res.status === 429) {
              state.error = t.errRate;
              return;
            }
            if (!res.ok) {
              state.error = t.errGeneric;
              return;
            }
            state.confirmed = { ...data, guestName: name, guestEmail: email };
            state.cancelled = false;
            state.step = 3;
          } catch {
            state.error = t.errGeneric;
          } finally {
            state.submitting = false;
            render();
          }
        },
      }, [
        el("div", { class: "bk-summary" }, [
          el("span", { text: topicLabel }),
          el("span", { text: "·" }),
          el("span", { text: formatDateLong(state.selectedSlot.startUtc, lang) }),
        ]),
        state.error ? el("p", { class: "bk-error", role: "alert", text: state.error }) : null,
        el("div", { class: "bk-field" }, [el("label", { for: "bk-name", text: t.nameLabel }), nameInput]),
        el("div", { class: "bk-field" }, [el("label", { for: "bk-email", text: t.emailLabel }), emailInput]),
        el("div", { class: "bk-field" }, [el("label", { for: "bk-notes", text: t.notesLabel }), notesInput]),
        hpInput,
        el("div", { class: "bk-footer" }, [
          el("button", {
            type: "button",
            class: "btn-sm",
            text: t.backBtn,
            onclick: () => {
              state.step = 1;
              state.error = "";
              render();
            },
          }),
          el("button", {
            type: "submit",
            class: "btn-sm primary",
            disabled: state.submitting,
            text: state.submitting ? t.submitting : t.submitBtn,
          }),
        ]),
      ]);
      bodyNodes.push(form);
    } else if (state.step === 3 && state.confirmed) {
      const c = state.confirmed;
      const isPending = c.status === "pending";
      const ticket = el("div", { class: "bk-ticket" }, [
        el("div", { class: "bk-ticket-top" }, [
          el("span", { class: "channel-badge", text: state.cancelled ? "CANCELLED" : isPending ? t.pendingTag : t.confirmedTag }),
          el("span", { class: "bk-code", text: c.code }),
        ]),
        el("div", { class: "bk-ticket-body" }, [
          isPending && !state.cancelled ? el("p", { class: "bk-sub", style: "margin-bottom:4px;", text: t.pendingNote }) : null,
          el("div", { class: "bk-ticket-row" }, [el("span", { text: t.topicLabel }), el("strong", { text: c.topicLabel })]),
          el("div", { class: "bk-ticket-row" }, [el("span", { text: t.timeLabel }), el("strong", { text: formatDateLong(c.startUtc, lang) })]),
          el("div", { class: "bk-ticket-row" }, [el("span", { text: t.guestLabel }), el("strong", { text: `${c.guestName} · ${c.guestEmail}` })]),
          state.cancelled
            ? el("p", { class: "bk-sub", text: t.cancelledMsg })
            : el("div", { class: "bk-ticket-actions" }, [
                el("a", { class: "btn-sm primary", href: c.googleCalendarUrl, target: "_blank", rel: "noopener", text: t.addGcal }),
                el("a", { class: "btn-sm", href: c.icsUrl, download: `Studio-Mingguw-${c.code}.ics`, text: t.downloadIcs }),
                el("a", { class: "btn-sm", href: c.whatsappUrl, target: "_blank", rel: "noopener", text: t.sendWa }),
              ]),
          state.error ? el("p", { class: "bk-error", role: "alert", text: state.error }) : null,
        ]),
      ]);
      bodyNodes.push(ticket);
      const bottomRow = el("div", { class: "bk-footer" });
      if (!state.cancelled) {
        bottomRow.append(
          el("button", {
            type: "button",
            class: "bk-cancel-link",
            text: state.submitting ? t.cancelling : t.cancelBtn,
            onclick: async () => {
              state.submitting = true;
              state.error = "";
              render();
              try {
                const res = await fetch(`${API_BASE}/api/bookings/${c.code}/cancel`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "omit",
                  body: JSON.stringify({ token: c.manageToken }),
                });
                if (!res.ok) throw new Error("cancel failed");
                state.cancelled = true;
              } catch {
                state.error = t.errGeneric;
              } finally {
                state.submitting = false;
                render();
              }
            },
          }),
        );
      } else {
        bottomRow.append(el("span"));
      }
      bottomRow.append(
        el("button", {
          type: "button",
          class: "btn-sm",
          text: t.bookAnother,
          onclick: () => {
            state.step = 1;
            state.selectedSlot = null;
            state.confirmed = null;
            state.cancelled = false;
            loadAvailability();
          },
        }),
      );
      bodyNodes.push(bottomRow);
    }

    const shell = el("div", { class: "bk-shell" }, [closeBtn, head, steps, ...bodyNodes]);
    dlg.replaceChildren(shell);
  }

  function openBooking(defaultTopic = "it-cloud") {
    if (DEFAULT_TOPICS[defaultTopic]) state.topic = defaultTopic;
    state.step = 1;
    state.selectedSlot = null;
    state.confirmed = null;
    state.cancelled = false;
    state.error = "";
    const dlg = ensureDialog();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    loadAvailability();
  }

  window.openStudioBooking = openBooking;

  for (const trigger of document.querySelectorAll("[data-open-booking]")) {
    trigger.addEventListener("click", () => openBooking(trigger.dataset.openBooking || "it-cloud"));
  }

  function checkHash() {
    if (location.hash === "#konsultasi" || location.hash === "#booking") {
      openBooking("it-cloud");
    }
  }
  window.addEventListener("hashchange", checkHash);
  checkHash();
}

initBooking();
