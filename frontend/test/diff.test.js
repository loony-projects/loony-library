import test from "node:test";
import assert from "node:assert/strict";
import { diffStats, lineDiff, withContext } from "../src/lib/diff.js";

const show = (diff) =>
  diff.map((l) => (l.type === "skip" ? `…${l.count}` : `${{ same: " ", del: "-", add: "+" }[l.type]}${l.text}`));

test("lineDiff marks removed, added and kept lines in order", () => {
  assert.deepEqual(show(lineDiff("a\nb\nc\nd", "a\nB\nc\nd\ne")), [" a", "-b", "+B", " c", " d", "+e"]);
  assert.deepEqual(show(lineDiff("same", "same")), [" same"]);
  assert.deepEqual(show(lineDiff("", "new")), ["-", "+new"]);
  assert.deepEqual(diffStats(lineDiff("x\ny", "y\nz")), { added: 1, removed: 1 });
});

test("lineDiff keeps a moved block's unchanged neighbours", () => {
  const before = ["intro", "one", "two", "three", "outro"].join("\n");
  const after = ["intro", "two", "three", "one", "outro"].join("\n");
  assert.deepEqual(show(lineDiff(before, after)), [" intro", "-one", " two", " three", "+one", " outro"]);
});

test("withContext folds long unchanged runs around the changes", () => {
  const before = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
  const after = before.replace("line 10", "line ten");
  assert.deepEqual(show(withContext(lineDiff(before, after), 2)), [
    "…8",
    " line 8",
    " line 9",
    "-line 10",
    "+line ten",
    " line 11",
    " line 12",
    "…7",
  ]);
});
