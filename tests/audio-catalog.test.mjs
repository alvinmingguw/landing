import assert from "node:assert/strict";
import test from "node:test";
import { activeBatch } from "../audio/catalog.js";
import { entries } from "../audio/inventory.js";

const now = Date.parse("2026-12-31T08:00:00+07:00");
const fixture = { status: "open", name: "Fixture item", summary: "Not production data", closesAt: "2027-01-03T18:30:00+07:00",
  shippingEstimate: "Fixture shipping period", warranty:"Fixture warranty", listing: "https://www.tokopedia.com/studiomingguw/sample-gear?track=yes#details" };
test("production has no offerings until Studio Mingguw confirms a batch", () => {
  if (!entries.length) assert.deepEqual(activeBatch(entries, now), []);
  // Future catalog additions may legitimately open a batch; all have to be complete.
  else for (const row of entries) assert.equal(activeBatch([row], Date.parse(row.closesAt) - 1).length, 1);
});
test("open batch returns sanitized confirmed product URL", () => {
  const [item] = activeBatch([{ ...fixture, photo:"./images/product.webp" }], now);
  assert.equal(item.target, "https://www.tokopedia.com/studiomingguw/sample-gear");
  assert.equal(item.photo, "./images/product.webp");
  assert.equal(item.time, Date.parse(fixture.closesAt));
});
test("pending, incomplete, ended and impossible dates stay closed", () => {
  for (const row of [{ ...fixture, status:"pending" }, { ...fixture, shippingEstimate:"" }, { ...fixture, closesAt:"2026-12-30T18:30:00+07:00" },
    { ...fixture, closesAt:"2027-02-31T18:30:00+07:00" }, { ...fixture, closesAt:"2027-01-03T18:30:00Z" }]) {
    assert.deepEqual(activeBatch([row], now), []);
  }
});
test("only the exact shop product on HTTPS is allowed", () => {
  for (const listing of ["http://www.tokopedia.com/studiomingguw/fixture", "https://www.tokopedia.com.evil.test/studiomingguw/fixture",
    "https://www.tokopedia.com/another-shop/fixture", "https://www.tokopedia.com/studiomingguw", "https://www.tokopedia.com:8080/studiomingguw/fixture",
    "https://foo@www.tokopedia.com/studiomingguw/fixture", "javascript:alert(1)"]) {
    assert.deepEqual(activeBatch([{ ...fixture, listing }], now), []);
  }
});
test("remote or cross-directory photos are not loaded", () => {
  for (const photo of ["https://example.com/photo.webp", "./images/../other.webp", "data:image/png;base64,a", "./images/script.svg"]) {
    assert.equal(activeBatch([{ ...fixture, photo }], now)[0].photo, null);
  }
});
