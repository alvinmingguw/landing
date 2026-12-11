import { entries } from "./inventory.js";

const acceptedHosts = new Set(["www.tokopedia.com", "tokopedia.com"]);
function listingURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !acceptedHosts.has(url.hostname) || url.port || url.username || url.password) return null;
    const match = /^\/studiomingguw\/[a-z0-9][a-z0-9-]*\/?$/i.test(url.pathname);
    return match ? "https://www.tokopedia.com" + url.pathname : null;
  } catch { return null; }
}
const optionalPhoto = path => typeof path === "string" && /^\.\/images\/[a-z0-9_-]+\.(?:webp|jpe?g|png)$/i.test(path) ? path : null;
const strings = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
export function activeBatch(rows, now = Date.now()) {
  if (!Array.isArray(rows) || !Number.isFinite(now)) return [];
  return rows.flatMap(row => {
    if (!row || row.status !== "open" || !strings(row.name, 100) || !strings(row.summary, 250) || !strings(row.shippingEstimate, 90) ||
        !strings(row.warranty, 150) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/.test(row.closesAt)) return [];
    const target = listingURL(row.listing);
    const time = Date.parse(row.closesAt);
    if (!target || !Number.isFinite(time) || time <= now) return [];
    // Date.parse normalizes some impossible calendar dates. Verify the input round trips in WIB.
    if (new Date(time + 7 * 60 * 60 * 1000).toISOString().slice(0, 19) !== row.closesAt.slice(0, 19)) return [];
    return [{name: row.name, summary: row.summary, shippingEstimate: row.shippingEstimate, warranty: row.warranty, time, target, photo: optionalPhoto(row.photo)}];
  });
}

function showCatalog() {
  const area = document.getElementById("catalog-products");
  const empty = document.getElementById("catalog-empty");
  const products = activeBatch(entries);
  if (!area || !empty || !products.length) return;
  const closeDate = new Intl.DateTimeFormat("id-ID", {timeZone:"Asia/Jakarta",dateStyle:"long",timeStyle:"short"});
  function text(parent, tag, copy, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = copy;
    parent.append(element);
    return element;
  }
  for (const item of products) {
    const card = document.createElement("article");
    card.className = "catalog-card";
    if (item.photo) {
      const photo = document.createElement("img");
      photo.src = item.photo;
      photo.alt = item.name;
      photo.loading = "lazy";
      photo.decoding = "async";
      card.append(photo);
    }
    text(card, "p", "Preorder", "status");
    text(card, "h3", item.name);
    text(card, "p", item.summary);
    text(card, "p", "Tutup: " + closeDate.format(item.time) + " WIB");
    text(card, "p", "Estimasi kirim: " + item.shippingEstimate);
    text(card, "p", "Garansi: " + item.warranty);
    const link = text(card, "a", "Lihat di Tokopedia", "button outline");
    link.href = item.target;
    area.append(card);
  }
  area.hidden = false;
  empty.hidden = true;
}
if (typeof document !== "undefined") showCatalog();
