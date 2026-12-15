import test from "node:test";
import assert from "node:assert/strict";
import { langAttr, timeAgo } from "../src/lib/format.js";

test("langAttr gives a lang attribute for real language codes only", () => {
  assert.equal(langAttr("brx"), "brx");
  assert.equal(langAttr("hi"), "hi");
  assert.equal(langAttr("EN"), "en", "canonicalized");
  assert.equal(langAttr("und"), undefined);
  assert.equal(langAttr(""), undefined);
  assert.equal(langAttr(null), undefined);
  assert.equal(langAttr("not a language"), undefined);
});

test("timeAgo says how long ago, then the date past a month", () => {
  const now = Date.parse("2026-12-15T12:00:00Z");
  const ago = (s) => timeAgo(new Date(now - s * 1000).toISOString(), now);
  assert.equal(ago(20), "just now");
  assert.match(ago(5 * 60), /5 minutes ago|5 min/);
  assert.match(ago(3 * 86400), /3 days ago/);
  assert.match(ago(86400), /yesterday/);
  assert.match(ago(40 * 86400), /2026/);
});

test("formatLanguage names Bodo even where the browser can't", async () => {
  const { formatLanguage } = await import("../src/lib/format.js");
  assert.equal(formatLanguage("brx"), "Bodo");
  assert.equal(formatLanguage("und"), null);
});
