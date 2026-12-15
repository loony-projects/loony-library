// Anchors for a section's subheadings, used by "On this page"
// (components/OnThisPage.jsx) and the subheading blocks themselves.

// Anchor for a heading, from its text, so a link to it keeps working when
// the book is reloaded (block ids change, the text usually doesn't). Letters
// of any script are kept ("विषय-सूची"), everything else becomes "-".
export function headingAnchor(text) {
  const slug = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "heading";
}

// The section's subheading blocks as { id, anchor, text }, with repeated
// headings numbered ("summary", "summary-2") so every anchor is unique.
export function subheadingsOf(blocks) {
  const seen = new Map();
  const out = [];
  for (const block of blocks) {
    if (block.block_type !== "subheading" || !block.content.text) continue;
    const base = headingAnchor(block.content.text);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    out.push({ id: block.id, anchor: n === 1 ? base : `${base}-${n}`, text: block.content.text });
  }
  return out;
}

// Scrolls to a heading and puts its anchor in the address bar, so the link
// can be copied and a reload comes back to the same place.
export function goToHeading(anchor) {
  const el = document.getElementById(anchor);
  if (!el) return;
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  history.replaceState(history.state, "", `#${encodeURIComponent(anchor)}`);
}
