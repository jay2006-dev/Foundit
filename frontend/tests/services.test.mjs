import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");

test("API services module defines expected endpoints and JSDoc helpers", () => {
  const source = fs.readFileSync(path.join(SRC_DIR, "api/services.js"), "utf8");
  for (const token of [
    "export const itemsApi",
    "export const claimsApi",
    "export const matchesApi",
    "export const recoveryApi",
    '"/items"',
    '"/claims"',
    '"/matches"',
    '"/recovery/handover/start"',
  ]) {
    assert.ok(source.includes(token), `Expected services.js to contain ${token}`);
  }
});

test("Refactored pages and modals enforce accessibility attributes", () => {
  const modal = fs.readFileSync(path.join(SRC_DIR, "components/discover/ItemDetailModal.jsx"), "utf8");
  assert.ok(modal.includes('role="dialog"'), "ItemDetailModal must expose role=dialog");
  assert.ok(modal.includes('aria-modal="true"'), "ItemDetailModal must expose aria-modal=true");
  assert.ok(modal.includes("aria-label="), "ItemDetailModal close button needs aria-label");

  const layout = fs.readFileSync(path.join(SRC_DIR, "layouts/DashboardLayout.jsx"), "utf8");
  assert.ok(layout.includes('role="dialog"'), "Mobile drawer must expose role=dialog");
  assert.ok(!layout.includes("<div className=\"flex-1 bg-slate-900/50\" onClick"), "Backdrop must use accessible button");

  const card = fs.readFileSync(path.join(SRC_DIR, "components/discover/DiscoverItemCard.jsx"), "utf8");
  assert.ok(card.includes("<button"), "DiscoverItemCard must use interactive button element");
  assert.ok(card.includes("aria-label="), "DiscoverItemCard must declare aria-label");
});
