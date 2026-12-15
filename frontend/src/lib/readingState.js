// What this browser remembers about reading, beyond the server's "current
// section per book": where in each section the reader was, and which
// sections they read to the end. Both live in localStorage, so they're per
// device. `storage` is injectable for tests.

const POSITIONS_KEY = "loony-positions";
const READ_KEY = "loony-read";
const MAX_POSITIONS = 300;

function load(storage, key, fallback) {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function store(storage, key, value) {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // full or unavailable: it just isn't remembered
  }
}
const defaultStorage = () => (typeof localStorage === "undefined" ? null : localStorage);

// ---------------------------------------------------------------- positions

// { block, offset }: the block at the top of the window, and how far its
// top was above the window's top edge (px). Null if none saved.
export function savedPosition(sectionId, storage = defaultStorage()) {
  const p = load(storage, POSITIONS_KEY, {})[sectionId];
  return p ? { block: p.block, offset: p.offset } : null;
}

// Saves a section's position; `null` forgets it (back at the top, or read
// to the end - next time it opens at the top). Keeps the newest few hundred.
export function savePosition(sectionId, position, storage = defaultStorage(), now = Date.now()) {
  const all = load(storage, POSITIONS_KEY, {});
  if (position) all[sectionId] = { ...position, at: now };
  else delete all[sectionId];
  const ids = Object.keys(all);
  if (ids.length > MAX_POSITIONS)
    ids
      .sort((a, b) => all[a].at - all[b].at)
      .slice(0, ids.length - MAX_POSITIONS)
      .forEach((id) => delete all[id]);
  store(storage, POSITIONS_KEY, all);
}

// ------------------------------------------------------- last visit

const LAST_KEY = "loony-last";

// The section last opened in each book on this device: the title page's
// "Continue reading" for a reader who isn't signed in (and the newer of this
// and the server's place for one who is).
export function noteVisit(bookSlug, sectionId, storage = defaultStorage(), now = Date.now()) {
  const all = load(storage, LAST_KEY, {});
  if (all[bookSlug]?.sectionId === sectionId) return;
  store(storage, LAST_KEY, { ...all, [bookSlug]: { sectionId, at: now } });
}
export function lastVisit(bookSlug, storage = defaultStorage()) {
  const v = load(storage, LAST_KEY, {})[bookSlug];
  return v ? { sectionId: v.sectionId, at: v.at } : null;
}

// ------------------------------------------------------- sections read

const listeners = new Set();
let cache = null; // { [bookSlug]: string[] }, parsed once per change

function readAll(storage) {
  if (!cache) cache = load(storage, READ_KEY, {});
  return cache;
}

// The ids of the sections read to the end in a book, as a Set. The same
// Set until something changes (useSyncExternalStore needs that).
const sets = new Map();
const NONE = [];
export function readSections(bookSlug, storage = defaultStorage()) {
  const ids = readAll(storage)[bookSlug] ?? NONE;
  const cached = sets.get(bookSlug);
  if (cached?.source === ids) return cached.set;
  const set = new Set(ids);
  sets.set(bookSlug, { source: ids, set });
  return set;
}

export function markRead(bookSlug, sectionId, storage = defaultStorage()) {
  const all = readAll(storage);
  if (all[bookSlug]?.includes(sectionId)) return;
  cache = { ...all, [bookSlug]: [...(all[bookSlug] ?? []), sectionId] };
  store(storage, READ_KEY, cache);
  listeners.forEach((fn) => fn());
}

export function subscribeRead(fn) {
  listeners.add(fn);
  // Another tab marking sections read.
  const onStorage = (e) => {
    if (e.key !== READ_KEY) return;
    cache = null;
    fn();
  };
  globalThis.addEventListener?.("storage", onStorage);
  return () => {
    listeners.delete(fn);
    globalThis.removeEventListener?.("storage", onStorage);
  };
}

// For tests: forget the parsed copy.
export function resetReadCache() {
  cache = null;
  sets.clear();
}

// How much of a chapter is read: { read, total } over all its sections,
// subsections included.
export function chapterProgress(chapter, read) {
  let total = 0;
  let done = 0;
  const walk = (nodes) => {
    for (const n of nodes) {
      total++;
      if (read.has(n.id)) done++;
      walk(n.children || []);
    }
  };
  walk(chapter.sections || []);
  return { read: done, total };
}
