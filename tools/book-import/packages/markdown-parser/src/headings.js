import { inlineText } from "./text.js";
import { sourceOf } from "./markdown.js";

// A heading's text is expected to look like one of:
//   "6. The Adverbs"
//   "3.3 Nouns"
//   "10.1.2Inclusive Particle"        (source has a missing space)
//   "Foreword"                        (front matter, no numbering)
// The numbering is kept with the heading (it's part of the subheading text
// and of matching a contents entry like "3.1 ...").
//
// The missing-space form is only accepted for dotted numbering: a single
// number glued to a word ("3D Graphics", "64-bit Atomics") is a title, not
// section 3 titled "D Graphics".
const NUMBERING_RE = /^(\d+(?:\.\d+)*)(\.?)(\s*)(.*)$/;

export function parseHeadingText(raw) {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  const match = cleaned.match(NUMBERING_RE);
  if (match) {
    const [, numbering, dot, space, rest] = match;
    const separated = dot || space || (numbering.includes(".") && /^\p{L}/u.test(rest));
    if (rest && separated) return { numbering, title: rest.trim() };
  }
  return { numbering: null, title: cleaned };
}

// Inline nodes that are plain text either way: a heading made only of these
// has no formatting worth keeping.
const PLAIN_INLINE = new Set(["text", "break"]);

// The heading's inline markdown ("Vol-1: Morphology *(Bases & Affixes)*"),
// without its "#" marker - only when it has formatting (emphasis, strong,
// code, links, ...), so the plain-text title stays the single source for
// ordinary headings. Bold around the whole heading ("## **Contents**", common
// in PDF conversions) is dropped: a heading is bold already.
function inlineMarkdown(node, source) {
  // "**X**" -> X, and "***X***" (emphasis around strong) -> "*X*".
  let children = node.children ?? [];
  let wrap = "";
  for (;;) {
    const only = children.length === 1 ? children[0] : null;
    if (only?.type === "strong") children = only.children ?? [];
    else if (!wrap && only?.type === "emphasis" && only.children?.length === 1 && only.children[0].type === "strong") {
      wrap = "*";
      children = only.children[0].children ?? [];
    } else break;
  }
  if (!source || !children.length || (!wrap && children.every((c) => PLAIN_INLINE.has(c.type)))) return null;
  const first = children[0].position;
  const last = children.at(-1).position;
  if (!first || !last) return null;
  const inner = sourceOf(source, { position: { start: first.start, end: last.end } }).replace(/\s+/g, " ").trim();
  return inner ? `${wrap}${inner}${wrap}` : null;
}

/**
 * Heading item for the parsed page: numbering/title split out of the
 * heading's plain text, plus its markdown level. Headings never create
 * chapters or sections (see buildOutlineByToc.js); they're used to locate
 * the chapters a contents page lists, and are otherwise kept as subheadings.
 * `markdown` is the heading's inline markdown when it has formatting.
 */
// Page anchors the PDF converter puts before a heading's text
// (`<span id="page-0-0"></span>**4 Discovery**`): tags, not words.
const ANCHOR_TAG = /^<\/?(?:span|a)\b[^>]*>$/i;
const withoutAnchors = (node) =>
  node.children?.some((c) => c.type === "html" && ANCHOR_TAG.test(c.value.trim()))
    ? { ...node, children: node.children.filter((c) => !(c.type === "html" && ANCHOR_TAG.test(c.value.trim()))) }
    : node;

export function headingItem(heading, { position, source } = {}) {
  const node = withoutAnchors(heading);
  const { numbering, title } = parseHeadingText(inlineText(node));
  const markdown = inlineMarkdown(node, source);
  return { kind: "heading", level: node.depth, numbering, title, position, ...(markdown && { markdown }) };
}

/**
 * Content of the `subheading` block a heading becomes: its plain text (for
 * search and the outline) and, when the heading has formatting, the inline
 * markdown the reader renders.
 */
export function subheadingContent(item, text) {
  return item.markdown ? { text, markdown: item.markdown } : { text };
}
