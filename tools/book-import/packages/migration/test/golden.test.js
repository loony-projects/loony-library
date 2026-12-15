import test from "node:test";
import assert from "node:assert/strict";
import { parseBookPages } from "@loony-library/markdown-parser";
import { compareSnapshots, snapshotOf } from "../src/golden.js";

const book = (body) =>
  parseBookPages([
    { file: "contents.md", source: "# Contents\n\n**1 First** 1\n\n**2 Second** 2\n" },
    { file: "one.md", source: `# First\n\n${body}` },
    { file: "two.md", source: "# Second\n\nSecond text.\n" },
  ]);

test("a book parsed the same way twice has no differences", () => {
  assert.deepEqual(compareSnapshots(snapshotOf(book("Text.")), snapshotOf(book("Text."))), []);
});

test("changed text, block types and chapters are each reported", () => {
  const before = snapshotOf(book("Text."));
  const [textLine] = compareSnapshots(before, snapshotOf(book("Other text.")));
  assert.match(textLine, /^section changed: First › .* \(text\)$/);
  const [typeLine] = compareSnapshots(before, snapshotOf(book("Text.\n\n```js\nx\n```")));
  assert.match(typeLine, /\(code 0→1\)$/);
  const renamed = structuredClone(before);
  renamed.chapters[1].title = "Second, renamed";
  const lines = compareSnapshots(before, renamed);
  assert.ok(lines.includes("chapter removed: Second, renamed") || lines.includes("chapter added: Second, renamed"));
});
