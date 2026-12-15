// The image a click in the section's text landed on, as what the lightbox
// shows: { src, alt, caption } - or null when the click wasn't on an image
// (or was on one inside a link, which keeps doing what links do).
export function imageFromClick(event) {
  const img = event.target.closest?.("img");
  if (!img || img.closest("a") || !img.closest(".section-content")) return null;
  return {
    element: img,
    src: img.currentSrc || img.src,
    alt: img.alt,
    caption: img.closest("figure")?.querySelector("figcaption")?.textContent ?? null,
  };
}
