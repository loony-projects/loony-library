// Cover designs: a small set of genre templates (presets), palettes, motifs,
// frames and type pairings, drawn as one fixed 400 x 600 HTML cover.
//
// Shared by the app's cover designer (frontend) and `./loony covers`
// (backend/scripts/covers.js), which renders covers to PNG in a headless
// browser after a book is deployed - so this file is plain ESM: no React, no
// "@/" imports, nothing that needs a bundler.
//
// A design is plain data (see DEFAULTS), saved next to the cover image so it
// can be edited again later. Everything in it is checked by cleanDesign()
// before use; coverHtml() escapes every piece of text.

export const COVER_WIDTH = 400;
export const COVER_HEIGHT = 600;

const SERIF_DEVANAGARI = '"Noto Serif Devanagari Variable"';
const SANS_DEVANAGARI = '"Noto Sans Devanagari Variable"';

// title / body (subtitle, blurb) / meta (tag, author, imprint). Devanagari
// (Bodo, Hindi) falls through to the Noto faces, which the others lack.
export const FONTS = {
  serif: {
    label: "Classic serif",
    hint: "Playfair + Garamond",
    title: `"Playfair Display Variable", ${SERIF_DEVANAGARI}, Georgia, serif`,
    body: `"Cormorant Garamond Variable", ${SERIF_DEVANAGARI}, Georgia, serif`,
    meta: `"Cinzel Variable", ${SERIF_DEVANAGARI}, Georgia, serif`,
  },
  sans: {
    label: "Modern Swiss",
    hint: "Montserrat + Geist",
    title: `"Montserrat Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
    body: `"Geist Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
    meta: `"Geist Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
  },
  editorial: {
    label: "Editorial mix",
    hint: "Garamond + Geist",
    title: `"Cormorant Garamond Variable", ${SERIF_DEVANAGARI}, Georgia, serif`,
    body: `"Cormorant Garamond Variable", ${SERIF_DEVANAGARI}, Georgia, serif`,
    meta: `"Geist Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
  },
  display: {
    label: "Bold geometric",
    hint: "Space Grotesk",
    title: `"Space Grotesk Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
    body: `"Geist Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
    meta: `"Space Grotesk Variable", ${SANS_DEVANAGARI}, system-ui, sans-serif`,
  },
};

// The web fonts a design draws with, Devanagari fallbacks included - the ones
// a saved image must carry.
export function fontFamilies(design) {
  const f = FONTS[cleanDesign(design).font];
  return new Set(
    [f.title, f.body, f.meta]
      .flatMap((stack) => stack.split(","))
      .map((name) => name.trim().replace(/^"|"$/g, ""))
      .filter((name) => name.endsWith(" Variable")),
  );
}

export const PALETTES = [
  { id: "parchment", name: "Parchment & amber", bg: "#f7f3eb", ink: "#1e242b", accent: "#b45309", dark: false },
  { id: "cobalt", name: "Swiss cobalt", bg: "#ffffff", ink: "#0f172a", accent: "#2563eb", dark: false },
  { id: "midnight", name: "Midnight crimson", bg: "#090d16", ink: "#f8fafc", accent: "#f43f5e", dark: true },
  { id: "sage", name: "Sage & stone", bg: "#edeae4", ink: "#292524", accent: "#657863", dark: false },
  { id: "navy", name: "Royal navy & gold", bg: "#13203c", ink: "#f8fafc", accent: "#eab308", dark: true },
  { id: "terracotta", name: "Terracotta sand", bg: "#f5ebe0", ink: "#3d2c2e", accent: "#c85a32", dark: false },
  { id: "forest", name: "Forest & brass", bg: "#1f3a2e", ink: "#f4efe3", accent: "#d6a84f", dark: true },
  { id: "plum", name: "Plum & rose", bg: "#3b1f33", ink: "#f8eef2", accent: "#f0a3b5", dark: true },
  { id: "slate", name: "Slate & ember", bg: "#1e293b", ink: "#f1f5f9", accent: "#fb923c", dark: true },
  { id: "teal", name: "Paper & teal", bg: "#f1f5f9", ink: "#0f172a", accent: "#0f766e", dark: false },
  { id: "ochre", name: "Ochre & ink", bg: "#e9c46a", ink: "#1d2433", accent: "#1d4e89", dark: false },
  { id: "lagoon", name: "Lagoon", bg: "#0b4f5c", ink: "#f0f7f4", accent: "#8ed1c6", dark: true },
];

export const MOTIFS = {
  emblem: "Emblem",
  botanical: "Botanical",
  horizon: "Horizon",
  geometric: "Bauhaus",
  orbits: "Orbits",
  lattice: "Lattice",
  none: "Type only",
};

export const BORDERS = {
  double: "Classic double rule",
  single: "Single hairline",
  topband: "Academic top band",
  split: "Modern side bar",
  none: "Borderless",
};

// Genre templates: the look only. The words always come from the book.
export const PRESETS = [
  {
    id: "classic",
    name: "Classic literary",
    desc: "Cream stock, double rule frame, timeless serif",
    palette: "parchment", font: "serif", motif: "emblem", border: "double", align: "center", upper: false,
  },
  {
    id: "modern",
    name: "Modern non-fiction",
    desc: "Swiss grid, bold sans, clean geometry",
    palette: "cobalt", font: "sans", motif: "geometric", border: "split", align: "left", upper: true,
  },
  {
    id: "academic",
    name: "Academic & textbook",
    desc: "Top header band, formal and structured",
    palette: "teal", font: "editorial", motif: "none", border: "topband", align: "left", upper: false,
  },
  {
    id: "minimal",
    name: "Poetry, art & memoir",
    desc: "Negative space, botanical line art",
    palette: "sage", font: "editorial", motif: "botanical", border: "single", align: "center", upper: false,
  },
  {
    id: "dramatic",
    name: "Dramatic & technical",
    desc: "Deep backdrop, luminous accent, display type",
    palette: "midnight", font: "display", motif: "horizon", border: "none", align: "center", upper: true,
  },
];

export const DEFAULTS = {
  version: 1,
  preset: "classic",
  tag: "",
  title: "",
  subtitle: "",
  authorPrefix: "",
  author: "",
  blurb: "",
  blurbPos: "hidden", // top | bottom | hidden
  imprint: "",
  bg: "#f7f3eb",
  ink: "#1e242b",
  accent: "#b45309",
  font: "serif",
  motif: "emblem", // a MOTIFS key, or "image"
  image: null, // a data: URL when motif is "image"
  artScale: 100,
  artOpacity: 85,
  border: "double",
  align: "center",
  upper: false,
};

const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const LIMITS = { tag: 120, title: 200, subtitle: 300, authorPrefix: 60, author: 300, blurb: 400, imprint: 200 };
export const MAX_IMAGE_CHARS = 3_000_000;

const clampInt = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : fallback);
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

// Any object in, a complete and safe design out.
export function cleanDesign(input) {
  const d = input && typeof input === "object" ? input : {};
  const out = { ...DEFAULTS };
  for (const [key, max] of Object.entries(LIMITS)) out[key] = typeof d[key] === "string" ? d[key].slice(0, max) : DEFAULTS[key];
  out.preset = pick(d.preset, PRESETS.map((p) => p.id), DEFAULTS.preset);
  out.blurbPos = pick(d.blurbPos, ["top", "bottom", "hidden"], DEFAULTS.blurbPos);
  for (const key of ["bg", "ink", "accent"]) out[key] = HEX.test(d[key]) ? d[key].toLowerCase() : DEFAULTS[key];
  out.font = pick(d.font, Object.keys(FONTS), DEFAULTS.font);
  out.image = typeof d.image === "string" && d.image.length <= MAX_IMAGE_CHARS && IMAGE.test(d.image) ? d.image : null;
  out.motif = d.motif === "image" && out.image ? "image" : pick(d.motif, Object.keys(MOTIFS), DEFAULTS.motif);
  out.artScale = clampInt(d.artScale, 40, 180, DEFAULTS.artScale);
  out.artOpacity = clampInt(d.artOpacity, 10, 100, DEFAULTS.artOpacity);
  out.border = pick(d.border, Object.keys(BORDERS), DEFAULTS.border);
  out.align = pick(d.align, ["center", "left"], DEFAULTS.align);
  out.upper = d.upper === true;
  return out;
}

export function palette(id) {
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

// The preset's look over a design, keeping its words.
export function applyPreset(design, presetId, paletteId) {
  const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0];
  const colours = palette(paletteId || p.palette);
  return cleanDesign({
    ...design,
    preset: p.id,
    bg: colours.bg,
    ink: colours.ink,
    accent: colours.accent,
    font: p.font,
    motif: p.motif,
    border: p.border,
    align: p.align,
    upper: p.upper,
  });
}

// ---------------------------------------------------------------------------
// Words from the book's own record. Nothing is invented: no blurbs or quotes.

const DEVANAGARI = /[ऀ-ॿ]/;

// "Java: The Complete Reference" -> Java / The Complete Reference;
// "सानखान्थि (Mathematics) — Class 6" -> सानखान्थि / Mathematics, tag Class 6.
export function splitTitle(title) {
  let main = String(title || "").trim();
  let tag = "";
  let subtitle = "";
  const dash = main.match(/^(.*\S)\s+[—–]\s+(\S.*)$/);
  if (dash) [, main, tag] = dash;
  const colon = main.match(/^([^:]*[^:\s]):\s+(\S.*)$/);
  const paren = main.match(/^(.*\S)\s*\(([^()]+)\)$/);
  if (colon) [, main, subtitle] = colon;
  else if (paren) [, main, subtitle] = paren;
  return { title: main, subtitle, tag };
}

function imprintLine(book, title) {
  let edition = String(book.edition || "").trim();
  if (/edition/i.test(title)) edition = "";
  else if (/^\d+(?:st|nd|rd|th)$/i.test(edition)) edition = `${edition} Edition`;
  return [edition, book.publisher, book.published_year].map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ");
}

export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const TEXTBOOK = /^bodo-(?:science|mathematics|social-science|geography|history|environmental-studies|glossary)$/;

// Which templates, palettes and motifs suit a book, from its category.
function choices(book) {
  const cat = book.category_slug || "";
  if (TEXTBOOK.test(cat))
    return { presets: ["academic"], palettes: ["teal", "terracotta", "sage", "parchment", "ochre", "cobalt"], motifs: ["none", "lattice", "orbits"] };
  if (/^bodo-(?:literature|religion)$/.test(cat))
    return { presets: ["minimal", "classic"], palettes: ["sage", "parchment", "forest", "plum", "navy"], motifs: ["botanical", "emblem"] };
  if (/^bodo-/.test(cat))
    return { presets: ["classic"], palettes: ["parchment", "navy", "forest", "terracotta", "plum"], motifs: ["emblem", "botanical"] };
  return {
    presets: ["modern", "dramatic", "academic", "classic"],
    palettes: null, // the preset's own family, below
    motifs: null,
  };
}

const FAMILY = {
  classic: { palettes: ["parchment", "navy", "forest", "terracotta"], motifs: ["emblem", "orbits"] },
  modern: { palettes: ["cobalt", "ochre", "terracotta", "teal"], motifs: ["geometric", "lattice"] },
  academic: { palettes: ["teal", "cobalt", "sage", "parchment"], motifs: ["none", "lattice"] },
  minimal: { palettes: ["sage", "parchment", "terracotta"], motifs: ["botanical"] },
  dramatic: { palettes: ["midnight", "slate", "lagoon", "plum", "navy"], motifs: ["horizon", "orbits"] },
};

// A design for a book that has none yet. Deterministic: books in one series
// (Science, Class 6-10) share a look; the same book always gets the same one.
export function autoDesign(book) {
  const { title, subtitle, tag } = splitTitle(book.title);
  const seriesSeed = String(book.series || "").trim();
  const seed = seriesSeed || book.slug || book.title || "";
  const h = hashString(seed);
  const c = choices(book);
  const preset = c.presets[h % c.presets.length];
  const fam = FAMILY[preset];
  const palettes = c.palettes || fam.palettes;
  const motifs = c.motifs || fam.motifs;
  const paletteId = palettes[Math.floor(h / 7) % palettes.length];
  const motif = motifs[Math.floor(h / 53) % motifs.length];

  let topLine = tag;
  if (!topLine && seriesSeed && seriesSeed !== title) topLine = book.volume ? `${seriesSeed} · Volume ${book.volume}` : seriesSeed;
  if (!topLine) topLine = book.category_name || "";

  const design = applyPreset(
    { title, subtitle, tag: topLine, author: book.author || "", imprint: imprintLine(book, book.title) },
    preset,
    paletteId,
  );
  design.motif = motif;
  // Capitals suit short Latin titles; long or Devanagari ones stay as written.
  design.upper = design.upper && !DEVANAGARI.test(title) && title.length <= 28;
  return design;
}

// ---------------------------------------------------------------------------
// Drawing.

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

const style = (o) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`)
    .join(";")
    .replace(/[&"<]/g, (ch) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;" })[ch]); // font names are quoted

export function motifSvg(motif, accent, ink, uid = "c") {
  switch (motif) {
    case "emblem":
      return `<svg viewBox="0 0 240 240" width="232" height="232" fill="none" stroke="${accent}" stroke-width="1.2">
        <circle cx="120" cy="120" r="96" stroke-dasharray="3 3" opacity="0.5"/>
        <circle cx="120" cy="120" r="78" opacity="0.35"/>
        <polygon points="120,32 208,120 120,208 32,120" opacity="0.4"/>
        <polygon points="120,52 188,120 120,188 52,120" stroke="${ink}" opacity="0.2"/>
        <circle cx="120" cy="120" r="14" fill="${accent}" fill-opacity="0.18"/></svg>`;
    case "botanical":
      return `<svg viewBox="0 0 240 260" width="240" height="260" fill="none" stroke="${accent}" stroke-width="1.5" stroke-linecap="round">
        <path d="M120 230 C120 165, 115 105, 120 35" opacity="0.7"/>
        <path d="M120 185 C85 170, 65 145, 62 120 C90 125, 108 148, 120 185 Z" fill="${accent}" fill-opacity="0.12"/>
        <path d="M120 160 C155 145, 175 120, 178 95 C150 100, 132 123, 120 160 Z" fill="${accent}" fill-opacity="0.12"/>
        <path d="M120 125 C90 110, 75 88, 74 66 C98 72, 112 92, 120 125 Z" fill="${accent}" fill-opacity="0.12"/>
        <path d="M120 95 C146 82, 160 64, 162 45 C142 50, 128 68, 120 95 Z" fill="${accent}" fill-opacity="0.12"/>
        <circle cx="120" cy="30" r="5" fill="${accent}" fill-opacity="0.5"/></svg>`;
    case "horizon":
      return `<svg viewBox="0 0 320 320" width="320" height="320" fill="none">
        <defs><radialGradient id="glow-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.55"/>
          <stop offset="65%" stop-color="${accent}" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="160" cy="155" r="130" fill="url(#glow-${uid})"/>
        <circle cx="160" cy="155" r="68" stroke="${accent}" stroke-width="1.5" opacity="0.75"/>
        <line x1="20" y1="155" x2="300" y2="155" stroke="${accent}" stroke-width="1.2" opacity="0.6"/>
        <line x1="55" y1="172" x2="265" y2="172" stroke="${ink}" stroke-width="0.8" opacity="0.3"/>
        <line x1="85" y1="188" x2="235" y2="188" stroke="${ink}" stroke-width="0.8" opacity="0.2"/></svg>`;
    case "geometric":
      return `<svg viewBox="0 0 300 300" width="288" height="288" fill="none">
        <rect x="40" y="40" width="110" height="110" fill="${accent}" fill-opacity="0.16"/>
        <circle cx="195" cy="155" r="65" fill="${accent}" fill-opacity="0.22"/>
        <line x1="30" y1="220" x2="270" y2="220" stroke="${ink}" stroke-width="2" opacity="0.25"/>
        <rect x="150" y="40" width="110" height="110" stroke="${ink}" stroke-width="1.2" opacity="0.22"/></svg>`;
    case "orbits":
      return `<svg viewBox="0 0 300 300" width="300" height="300" fill="none" stroke="${accent}">
        <ellipse cx="150" cy="150" rx="132" ry="52" stroke-width="1.1" opacity="0.45" transform="rotate(-24 150 150)"/>
        <ellipse cx="150" cy="150" rx="132" ry="52" stroke-width="1.1" opacity="0.35" transform="rotate(36 150 150)"/>
        <ellipse cx="150" cy="150" rx="132" ry="52" stroke="${ink}" stroke-width="0.8" opacity="0.18" transform="rotate(96 150 150)"/>
        <circle cx="150" cy="150" r="20" fill="${accent}" fill-opacity="0.22" stroke="none"/>
        <circle cx="262" cy="98" r="5" fill="${accent}" fill-opacity="0.6" stroke="none"/></svg>`;
    case "lattice": {
      let dots = "";
      for (let y = 0; y < 9; y++)
        for (let x = 0; x < 9; x++) {
          // Dots fade and shrink away from the centre; the corners drop out.
          const d = Math.hypot(x - 4, y - 4);
          const r = 3.2 - d * 0.5;
          if (r < 0.5) continue;
          dots += `<circle cx="${20 + x * 32.5}" cy="${20 + y * 32.5}" r="${r.toFixed(2)}" fill="${(x + y) % 3 ? accent : ink}" opacity="${(0.55 - d * 0.08).toFixed(2)}"/>`;
        }
      return `<svg viewBox="0 0 300 300" width="300" height="300">${dots}</svg>`;
    }
    default:
      return "";
  }
}

function frameHtml(d) {
  const { border, accent, ink } = d;
  const box = (o) => `<div style="${style({ position: "absolute", ...o })}"></div>`;
  if (border === "double")
    return box({ inset: "16px", border: `1px solid ${accent}`, opacity: 0.45 }) + box({ inset: "20px", border: `1px solid ${ink}`, opacity: 0.25 });
  if (border === "single") return box({ inset: "20px", border: `1px solid ${ink}`, opacity: 0.35 });
  if (border === "topband")
    return (
      box({ top: 0, left: 0, right: 0, height: "12px", background: accent }) +
      box({ bottom: 0, left: 0, right: 0, height: "6px", background: accent, opacity: 0.8 }) +
      box({ top: "64px", left: "28px", right: "28px", height: "1px", background: ink, opacity: 0.25 })
    );
  if (border === "split")
    return box({ top: 0, left: 0, bottom: 0, width: "14px", background: accent }) + box({ bottom: 0, left: 0, right: 0, height: "112px", background: accent, opacity: 0.1 });
  return "";
}

// Starting title sizes; fitCover() shrinks them until everything fits.
export const TITLE_SIZE = { serif: 40, sans: 36, editorial: 46, display: 42 };

// The cover's HTML, 400 x 600 px. `uid` keeps SVG ids apart when several
// covers share a page.
export function coverHtml(input, { uid = "c" } = {}) {
  const d = cleanDesign(input);
  const f = FONTS[d.font];
  const left = d.align === "left";
  const centred = left ? {} : { marginLeft: "auto", marginRight: "auto" };
  const scale = d.artScale / 100;
  const opacity = d.artOpacity / 100;

  let art = "";
  if (d.motif === "image" && d.image)
    art = `<img src="${esc(d.image)}" alt="" style="${style({ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})`, opacity })}">`;
  else if (d.motif !== "none")
    art = `<div style="${style({ transform: `scale(${scale})`, opacity, display: "flex" })}">${motifSvg(d.motif, d.accent, d.ink, uid)}</div>`;

  const line = (text, s, attrs = "") => (String(text).trim() ? `<div ${attrs} style="${style(s)}">${esc(text)}</div>` : "");
  const meta = { fontFamily: f.meta, textTransform: "uppercase" };
  const blurb = { fontFamily: f.body, fontStyle: "italic", fontSize: "14px", lineHeight: 1.35, maxWidth: "88%", opacity: 0.85, ...centred };
  const pad = d.border === "split" ? "44px 40px 40px 48px" : d.border === "topband" ? "26px 40px 40px" : "44px 40px";

  // Short titles start larger; fitCover() only ever shrinks.
  const longest = Math.max(0, ...d.title.split(/\n/).map((l) => l.trim().length));
  const titleSize = Math.round(TITLE_SIZE[d.font] * (longest <= 12 ? 1.4 : longest <= 22 ? 1.15 : 1));
  const titleHtml = esc(d.title)
    .split(/\n/)
    .map((l) => l.trim())
    .join("<br>");

  return `<div data-cover style="${style({
    position: "relative",
    width: `${COVER_WIDTH}px`,
    height: `${COVER_HEIGHT}px`,
    overflow: "hidden",
    background: d.bg,
    color: d.ink,
    textAlign: left ? "left" : "center",
    fontKerning: "normal",
    WebkitFontSmoothing: "antialiased",
  })}">
  <div style="${style({
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    pointerEvents: "none",
  })}"><div style="${style({
    display: "flex",
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    // Left-set type reads from the left: the motif sits off to the lower right.
    transform: left && d.motif !== "image" ? "translate(30%, 24%)" : undefined,
  })}">${art}</div></div>
  <div style="${style({ position: "absolute", inset: 0, pointerEvents: "none" })}">${frameHtml(d)}</div>
  <div data-cover-content style="${style({ position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: pad, overflow: "hidden", boxSizing: "border-box" })}">
    <div style="${style({ display: "flex", flexDirection: "column", gap: "10px", alignItems: left ? "flex-start" : "center" })}">
      ${line(d.tag, { ...meta, fontSize: "11px", letterSpacing: "0.22em", fontWeight: 600, opacity: 0.9, lineHeight: 1.5 })}
      ${d.blurbPos === "top" ? line(d.blurb, blurb) : ""}
    </div>
    <div data-cover-middle style="${style({ margin: "auto 0", padding: "16px 0", display: "flex", flexDirection: "column", gap: "14px", alignItems: left ? "flex-start" : "center" })}">
      <div data-cover-title data-size="${titleSize}" style="${style({
        fontFamily: f.title,
        fontSize: `${titleSize}px`,
        fontWeight: d.font === "editorial" ? 600 : 700,
        lineHeight: 1.12,
        letterSpacing: d.upper ? "0.01em" : "-0.01em",
        textTransform: d.upper ? "uppercase" : "none",
        textWrap: "balance",
        overflowWrap: "normal",
        width: "100%",
      })}">${titleHtml}</div>
      <div style="${style({ display: "flex", alignItems: "center", gap: "8px", justifyContent: left ? "flex-start" : "center" })}">
        <span style="${style({ height: "1px", width: "40px", background: "currentColor", opacity: 0.4 })}"></span>
        <span style="${style({ width: "6px", height: "6px", transform: "rotate(45deg)", background: d.accent, display: "inline-block" })}"></span>
        <span style="${style({ height: "1px", width: "40px", background: "currentColor", opacity: 0.4 })}"></span>
      </div>
      ${line(d.subtitle, { fontFamily: f.body, fontSize: d.font === "serif" || d.font === "editorial" ? "19px" : "15px", lineHeight: 1.4, maxWidth: "92%", opacity: 0.9, textWrap: "balance", ...centred }, "data-cover-subtitle")}
    </div>
    <div style="${style({ display: "flex", flexDirection: "column", gap: "8px", alignItems: left ? "flex-start" : "center" })}">
      ${d.blurbPos === "bottom" ? line(d.blurb, blurb) : ""}
      ${line(d.authorPrefix, { fontFamily: f.body, fontStyle: "italic", fontSize: "13px", opacity: 0.75 })}
      ${line(d.author, { ...meta, fontSize: "15px", fontWeight: 700, letterSpacing: "0.14em", lineHeight: 1.4, maxWidth: "100%" }, "data-cover-author")}
      ${line(d.imprint, { ...meta, fontSize: "9px", letterSpacing: "0.2em", opacity: 0.65, lineHeight: 1.5 })}
    </div>
  </div>
</div>`;
}

// Shrinks the title (then subtitle and author) until nothing overflows the
// cover or runs past its width. Needs a laid-out DOM and loaded fonts.
// Self-contained (no outside names) so a headless browser can run it too.
export function fitCover(root) {
  const cover = root.matches?.("[data-cover]") ? root : root.querySelector("[data-cover]");
  if (!cover) return;
  const content = cover.querySelector("[data-cover-content]");
  const title = cover.querySelector("[data-cover-title]");
  const subtitle = cover.querySelector("[data-cover-subtitle]");
  const author = cover.querySelector("[data-cover-author]");
  const wide = (el) => el && el.scrollWidth > el.clientWidth + 1;
  const tall = () => content.scrollHeight > content.clientHeight + 1;
  // Each run starts from the drawn sizes, so fitting again (after the fonts
  // arrive) can grow text back.
  const shrink = (el, min, test) => {
    if (!el) return;
    el.dataset.size ??= parseFloat(getComputedStyle(el).fontSize);
    let size = Number(el.dataset.size);
    el.style.fontSize = `${size}px`;
    while (test() && size > min) {
      size -= 1;
      el.style.fontSize = `${size}px`;
    }
  };
  shrink(title, 16, () => wide(title) || tall());
  shrink(subtitle, 11, tall);
  shrink(author, 10, () => wide(author) || tall());
}
