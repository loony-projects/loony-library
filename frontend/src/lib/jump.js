// Jumping to a place in a section, such as a heading (#anchor).

// Scrolls `el` into view and keeps it there while the content around it
// changes size - images and fonts above it finish loading afterwards and
// would push it away - until that settles (3s) or the reader scrolls
// themselves. Returns a function that stops holding it.
export function holdInView(el, { block = "start" } = {}) {
  const place = () => el.scrollIntoView({ block });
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
