import test from "node:test";
import assert from "node:assert/strict";
import { langAttr } from "../src/lib/format.js";

test("langAttr gives a lang attribute for real language codes only", () => {
  assert.equal(langAttr("brx"), "brx");
  assert.equal(langAttr("hi"), "hi");
  assert.equal(langAttr("EN"), "en", "canonicalized");
  assert.equal(langAttr("und"), undefined);
  assert.equal(langAttr(""), undefined);
  assert.equal(langAttr(null), undefined);
  assert.equal(langAttr("not a language"), undefined);
});
