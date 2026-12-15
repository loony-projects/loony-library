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

test("startSection skips the front pages: preface or introduction, else chapter 1", async () => {
  const { startSection, isMatter } = await import("../src/lib/toc.js");
  const sec = (id, title, children = []) => ({ id, title, children });
  const chap = (id, role, sections) => ({ id, role, sections });
  const front = chap("f", "front_matter", [sec("cover", "Cover"), sec("copy", "Copyright"), sec("pref", "Preface to the Second Edition")]);
  const one = chap("c1", "chapter", [sec("s1", "Getting started")]);
  assert.equal(startSection({ chapters: [front, one] }).id, "pref");
  assert.equal(startSection({ chapters: [chap("f", "front_matter", [sec("cover", "Cover")]), one] }).id, "s1");
  // A preface of its own comes first; parts are passed over for their chapters.
  assert.equal(startSection({ chapters: [front, chap("p", "preface", [sec("pp", "Preface")]), one] }).id, "pp");
  assert.equal(startSection({ chapters: [chap("f", "front_matter", []), chap("p1", "part", [sec("pi", "Part I")]), one] }).id, "s1");
  // Only front pages: the first one, rather than nothing.
  assert.equal(startSection({ chapters: [chap("f", "front_matter", [sec("cover", "Cover")])] }).id, "cover");
  assert.equal(startSection({ chapters: [] }), null);
  assert.deepEqual([isMatter({ role: "front_matter" }), isMatter({ role: "appendix" }), isMatter({ role: null })], [true, false, false]);
});
