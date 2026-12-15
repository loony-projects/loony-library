// Jumping to a place in a section: a heading (#anchor) or a search match.

// Scrolls `el` into view and keeps it there while the content around it
// changes size - images and fonts above it finish loading afterwards and
// would push it away - until that settles (3s) or the reader scrolls
// themselves. Returns a function that stops holding it.
// `offset` (px) puts el's top that far below the window's top instead.
export function holdInView(el, { block = "start", offset } = {}) {
  const place = () =>
    offset === undefined
      ? el.scrollIntoView({ block })
      : window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset });
  place();
  const resized = new ResizeObserver(place);
  resized.observe(el.closest(".section-content") ?? document.body);
  const events = ["wheel", "touchstart", "keydown", "pointerdown"];
  const stop = () => {
    resized.disconnect();
    clearTimeout(timer);
    events.forEach((e) => window.removeEventListener(e, stop));
  };
  const timer = setTimeout(stop, 3000);
  events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
  return stop;
}

// Text ranges in `root` where any of `terms` occurs (case-insensitive,
// whole words only, so "run" doesn't light up inside "truncate").
export function termRanges(root, terms) {
  const words = terms.filter(Boolean).map((t) => t.toLowerCase());
  if (!words.length) return [];
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${escaped.join("|")})(?![\\p{L}\\p{M}\\p{N}])`, "giu");
  const ranges = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    for (const m of node.textContent.matchAll(pattern)) {
      const range = new Range();
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      ranges.push(range);
    }
  }
  return ranges;
}

// Highlights `terms` in `root` under the CSS highlight `name` (styled with
// ::highlight(name) in index.css). Returns a function that removes it. Does
// nothing where the browser lacks the CSS Custom Highlight API.
export function highlightTerms(root, terms, name) {
  if (!root || !globalThis.CSS?.highlights || !globalThis.Highlight) return () => {};
  CSS.highlights.set(name, new Highlight(...termRanges(root, terms)));
  return () => CSS.highlights.delete(name);
}
