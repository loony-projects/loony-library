import test from "node:test";
import assert from "node:assert/strict";
import {
  chapterProgress,
  markRead,
  readSections,
  resetReadCache,
  savedPosition,
  savePosition,
  subscribeRead,
} from "../src/lib/readingState.js";

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

test("positions are saved, forgotten, and capped to the newest", () => {
  const s = memoryStorage();
  savePosition("a", { block: "b1", offset: 40 }, s, 1);
  assert.deepEqual(savedPosition("a", s), { block: "b1", offset: 40 });
  savePosition("a", null, s, 2);
  assert.equal(savedPosition("a", s), null);
  for (let i = 0; i < 305; i++) savePosition(`s${i}`, { block: "x", offset: 0 }, s, 10 + i);
  assert.equal(savedPosition("s0", s), null, "oldest dropped");
  assert.ok(savedPosition("s304", s));
});

test("sections read are kept per book, notify listeners, and give chapter progress", () => {
  resetReadCache();
  const s = memoryStorage();
  let calls = 0;
  const stop = subscribeRead(() => calls++);
  const before = readSections("book", s);
  assert.equal(readSections("book", s), before, "same Set while nothing changes");
  markRead("book", "s1", s);
  markRead("book", "s1", s);
  assert.equal(calls, 1);
  stop();
  const read = readSections("book", s);
  assert.notEqual(read, before);
  assert.ok(read.has("s1"));
  const chapter = { sections: [{ id: "s1", children: [{ id: "s2", children: [] }] }, { id: "s3", children: [] }] };
  assert.deepEqual(chapterProgress(chapter, read), { read: 1, total: 3 });
  resetReadCache();
  assert.ok(readSections("book", s).has("s1"), "read back from storage");
});

test("noteVisit / lastVisit: the section last opened in each book", async () => {
  const { lastVisit, noteVisit } = await import("../src/lib/readingState.js");
  const s = memoryStorage();
  assert.equal(lastVisit("book", s), null);
  noteVisit("book", "a", s, 100);
  noteVisit("other", "x", s, 200);
  noteVisit("book", "b", s, 300);
  assert.deepEqual(lastVisit("book", s), { sectionId: "b", at: 300 });
  assert.deepEqual(lastVisit("other", s), { sectionId: "x", at: 200 });
});
