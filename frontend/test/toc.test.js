import test from "node:test";
import assert from "node:assert/strict";
import { groupByParts, partOfChapter } from "../src/lib/toc.js";

const ch = (id, role) => ({ id, role, sections: [] });

test("groupByParts nests chapters under the part before them", () => {
  const grouped = groupByParts([
    ch("front", "front_matter"),
    ch("p1", "part"),
    ch("c1", "chapter"),
    ch("c2", null),
    ch("p2", "part"),
    ch("c3", "chapter"),
    ch("appendix", "appendix"),
    ch("c4", "chapter"),
  ]);
  const shape = grouped.map((n) => (n.chapters ? `${n.id}[${n.chapters.map((c) => c.id)}]` : n.id));
  assert.deepEqual(shape, ["front", "p1[c1,c2]", "p2[c3]", "appendix", "c4"]);
});

test("a book without parts is unchanged, and partOfChapter finds the part", () => {
  const chapters = [ch("a", "chapter"), ch("b", "chapter")];
  assert.deepEqual(groupByParts(chapters), chapters);
  const toc = { chapters: [ch("p", "part"), ch("c", "chapter")] };
  assert.equal(partOfChapter(toc, "c").id, "p");
  assert.equal(partOfChapter(toc, "p"), null);
});
