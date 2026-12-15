// Turns the designer's live cover (inline-styled HTML from coverDesign.js)
// into a PNG in the browser: the cover goes into an SVG <foreignObject>
// with its fonts inlined as data: URLs (an SVG drawn as an image can't load
// anything), and the SVG is drawn onto a canvas at `scale` times its size.
import { COVER_HEIGHT, COVER_WIDTH } from "./coverDesign";

const fontData = new Map(); // font file URL -> Promise<data: URL>

function dataUrl(url) {
  if (!fontData.has(url))
    fontData.set(
      url,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`font ${url}: ${r.status}`);
          return r.blob();
        })
        .then(
          (blob) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            }),
        ),
    );
  return fontData.get(url);
}

function* fontFaceRules(rules, base) {
  for (const rule of rules) {
    if (rule instanceof CSSFontFaceRule) yield [rule, base];
    else if (rule instanceof CSSImportRule && rule.styleSheet) yield* sheetRules(rule.styleSheet);
    else if (rule.cssRules) yield* fontFaceRules(rule.cssRules, base);
  }
}
function* sheetRules(sheet) {
  let rules;
  try {
    rules = sheet.cssRules;
  } catch {
    return; // another origin's stylesheet
  }
  yield* fontFaceRules(rules, sheet.href || document.baseURI);
}

// The page's @font-face rules for these families, with their files inlined.
export async function fontFaceCss(families) {
  const out = [];
  for (const sheet of document.styleSheets)
    for (const [rule, base] of sheetRules(sheet)) {
      const family = rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim();
      if (!families.has(family)) continue;
      let css = rule.cssText;
      const urls = new Set([...css.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)].map((m) => m[2]));
      for (const url of urls) if (!url.startsWith("data:")) css = css.split(url).join(await dataUrl(new URL(url, base).href));
      out.push(css);
    }
  return out.join("\n");
}

// A PNG Blob of `node` (the [data-cover] element, laid out and fitted).
export async function coverPng(node, families, scale = 3) {
  const css = await fontFaceCss(families);
  const width = COVER_WIDTH * scale;
  const height = COVER_HEIGHT * scale;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${COVER_WIDTH} ${COVER_HEIGHT}">` +
    `<foreignObject x="0" y="0" width="${COVER_WIDTH}" height="${COVER_HEIGHT}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${new XMLSerializer().serializeToString(node)}</div>` +
    `</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  // Fonts inside the SVG finish a moment after decode in some browsers.
  await new Promise((r) => setTimeout(r, 150));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(img, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn’t draw the cover"))), "image/png"),
  );
}

// An uploaded picture, made small enough to keep in the design: at most
// 1200 x 1800, as JPEG.
export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, 1200 / bitmap.width, 1800 / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
