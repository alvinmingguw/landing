import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const dockerfile = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
const deploySh = fs.readFileSync(path.join(root, "deploy.sh"), "utf8");

test("all referenced local assets exist and are non-empty", () => {
  const refs = new Set([
    ...html.matchAll(/(?:src|href)=["'](\.\/(?:assets|audio)\/[^"'?#]+)(?:[?#][^"']*)?["']/g),
  ].map((m) => m[1]));
  assert.ok(refs.size >= 9, `Expected >= 9 local asset refs, got ${refs.size}`);
  for (const rel of refs) {
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `Missing asset: ${rel}`);
    const stat = fs.statSync(abs);
    assert.ok(stat.isDirectory() || stat.size > 0, `Empty asset: ${rel}`);
  }
});

test("required Studio Mingguw products and client offerings are showcased", () => {
  const required = [
    "SlatePurr",
    "PayBridge",
    "Barengan",
    "PointerSmith",
    "OrchestraVision",
    "LoudnessAlert",
    "AeroCrash Insight",
    "Stagebox Manager",
    "Studio Mingguw Audio",
    "Jolie Dame",
    "TemuStories",
    "GKI Perumnas Connect",
    "GKI Presenter",
  ];
  for (const name of required) {
    assert.ok(html.includes(name), `Missing required offering: ${name}`);
  }
});

test("stable and preview channels are explicitly separated", () => {
  assert.ok(html.includes('id="stable-products"'), "Missing stable products grid");
  assert.ok(html.includes('id="preview-products"'), "Missing preview products grid");
  assert.ok(html.includes('data-channel="stable"'), "Missing stable channel markers");
  assert.ok(html.includes('data-channel="preview"'), "Missing preview channel markers");
  assert.ok(html.includes('data-filter="stable"'), "Missing stable filter button");
  assert.ok(html.includes('data-filter="preview"'), "Missing preview filter button");
});

test("no dead, private, internal, or third-party font leak URLs exist", () => {
  const forbidden = [
    "cinelog.alvinmingguw.biz.id",
    "ask-jps.alvinmingguw.biz.id",
    "hermes.alvinmingguw.biz.id",
    "dokploy.alvinmingguw.biz.id",
    "ci.alvinmingguw.biz.id",
    "workflow.alvinmingguw.biz.id",
    "debugger.alvinmingguw.biz.id",
    "wireshark-lab.alvinmingguw.biz.id",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
    "github.com/alvinmingguw/orchestra-vision",
    "github.com/alvinmingguw/loudness-alert",
    "github.com/alvinmingguw/aerocrash-insight",
    "github.com/alvinmingguw/pointersmith",
    "github.com/alvinmingguw/slatepurr",
  ];
  for (const bad of forbidden) {
    assert.ok(!html.includes(bad), `Forbidden URL/leak found in index.html: ${bad}`);
  }
});

test("no duplicate canonical URLs in CATALOG directory", () => {
  const catalogMatch = html.match(/const CATALOG = \[([\s\S]*?)\n      \];/);
  assert.ok(catalogMatch, "CATALOG array not found");
  const urls = [...catalogMatch[1].matchAll(/^\s+url:\s*"([^"]+)"/gm)].map((m) => m[1]);
  assert.ok(urls.length >= 12, `Expected >= 12 CATALOG entries, got ${urls.length}`);
  const unique = new Set(urls);
  assert.equal(unique.size, urls.length, `Duplicate URLs in CATALOG: ${urls}`);
});

test("cookie-free analytics consent and GPC/DNT guards exist with zero cookie writes", () => {
  assert.ok(!/document\.cookie\s*=/.test(html), "index.html must not write cookies");
  assert.ok(html.includes('id="privacy-bar"'), "Missing privacy consent bar");
  assert.ok(html.includes('id="open-privacy-prefs"'), "Missing footer privacy prefs button");
  assert.ok(html.includes("globalPrivacyControl"), "Missing GPC check");
  assert.ok(html.includes("doNotTrack"), "Missing DNT check");
  assert.ok(html.includes('referrerPolicy = "no-referrer"'), "Missing no-referrer on beacon");
});

test("deployment scripts copy assets directory", () => {
  assert.ok(dockerfile.includes("COPY assets/ /usr/share/nginx/html/assets/"), "Dockerfile missing COPY assets/");
  assert.ok(dockerfile.includes("COPY booking/ /usr/share/nginx/html/booking/"), "Dockerfile missing COPY booking/");
  assert.ok(deploySh.includes("assets"), "deploy.sh missing assets sync");
  assert.ok(deploySh.includes("booking"), "deploy.sh missing booking sync");
});

test("consultation self-booking integration and natural ID/EN copy are present", () => {
  assert.ok(fs.existsSync(path.join(root, "booking/booking.css")), "Missing booking/booking.css");
  assert.ok(fs.existsSync(path.join(root, "booking/booking.js")), "Missing booking/booking.js");
  assert.ok(html.includes("data-open-booking"), "Missing self-booking trigger button");
  assert.ok(html.includes("https://booking.alvinmingguw.biz.id/admin"), "Missing Host Admin footer link");
  assert.ok(!html.includes("Pratinjau"), "Stiff word 'Pratinjau' should not appear in index.html");
  const bookingJs = fs.readFileSync(path.join(root, "booking/booking.js"), "utf8");
  assert.ok(bookingJs.includes("${API_BASE}/admin"), "Missing Host Admin link in booking modal");
  assert.ok(bookingJs.includes("data.durationMin"), "booking.js should sync durationMin from API");
  assert.ok(bookingJs.includes("data.rateLabel"), "booking.js should sync rateLabel from API");
});

test("GKI health check remains on-demand inside monitorServices", () => {
  const fnMatch = html.match(/function monitorServices\(\) \{([\s\S]*?)\n      \}/);
  assert.ok(fnMatch, "monitorServices function not found");
  assert.ok(fnMatch[1].includes("/api/integrations/health"), "Health endpoint missing from monitorServices");
  assert.ok(fnMatch[1].includes("request.abort()"), "AbortController cleanup missing");
});
