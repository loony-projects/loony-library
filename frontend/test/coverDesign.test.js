import test from "node:test";
import assert from "node:assert/strict";
import { applyPreset, autoDesign, cleanDesign, coverHtml, fontFamilies, splitTitle } from "../src/lib/coverDesign.js";

test("splitTitle: subtitle after a colon or in closing brackets, a dash part on top", () => {
  assert.deepEqual(splitTitle("Java: The Complete Reference, Ninth Edition"), {
    title: "Java",
    subtitle: "The Complete Reference, Ninth Edition",
    tag: "",
  });
  assert.deepEqual(splitTitle("सानखान्थि (Mathematics) — Class 6"), { title: "सानखान्थि", subtitle: "Mathematics", tag: "Class 6" });
  assert.deepEqual(splitTitle("Modern Bodo Grammar, Vol. 1: Morphology (Bases and Affixes)"), {
    title: "Modern Bodo Grammar, Vol. 1",
    subtitle: "Morphology (Bases and Affixes)",
    tag: "",
  });
  assert.deepEqual(splitTitle("Fluent Python"), { title: "Fluent Python", subtitle: "", tag: "" });
});

test("autoDesign uses only the book's own words, and a series shares one look", () => {
  const book = (n) => ({
    slug: `bodo-science-class-${n}`,
    title: `बिगियान (Science) — Class ${n}`,
    series: "बिगियान",
    volume: n,
    category_slug: "bodo-science",
    category_name: "Science",
  });
  const six = autoDesign(book(6));
  const ten = autoDesign(book(10));
  assert.deepEqual([six.title, six.subtitle, six.tag, six.blurb, six.author], ["बिगियान", "Science", "Class 6", "", ""]);
  assert.equal(six.preset, "academic");
  for (const key of ["preset", "bg", "ink", "accent", "font", "motif", "border"]) assert.equal(six[key], ten[key], key);
  // The same book always gets the same cover.
  assert.deepEqual(autoDesign(book(6)), six);

  const java = autoDesign({
    slug: "java",
    title: "Java: The Complete Reference, Ninth Edition",
    author: "Herbert Schildt",
    publisher: "McGraw-Hill",
    edition: "9th",
    published_year: 2014,
    category_name: "Programming Languages",
  });
  // The title already names the edition: the imprint doesn't repeat it.
  assert.equal(java.imprint, "McGraw-Hill · 2014");
  assert.equal(java.tag, "Programming Languages");
  assert.equal(autoDesign({ slug: "x", title: "X", edition: "3rd", publisher: "P" }).imprint, "3rd Edition · P");
});

test("cleanDesign keeps only known values", () => {
  const d = cleanDesign({
    bg: "red;background:url(x)",
    ink: "#ABCDEF",
    font: "comic",
    motif: "image",
    image: "javascript:alert(1)",
    artScale: 9999,
    upper: "yes",
    title: 42,
  });
  assert.equal(d.bg, "#f7f3eb");
  assert.equal(d.ink, "#abcdef");
  assert.equal(d.font, "serif");
  assert.equal(d.image, null);
  assert.equal(d.motif, "emblem"); // no picture, so not "image"
  assert.equal(d.artScale, 180);
  assert.equal(d.upper, false);
  assert.equal(d.title, "");
  assert.equal(cleanDesign({ motif: "image", image: "data:image/png;base64,AAAA" }).motif, "image");
});

test("coverHtml escapes the words and keeps style attributes whole", () => {
  const html = coverHtml({ title: 'A <b>"bold"</b>\nline', author: "O'Brien & Co", font: "serif" });
  assert.ok(!html.includes("<b>"));
  assert.match(html, /A &lt;b&gt;&quot;bold&quot;&lt;\/b&gt;<br>line/);
  assert.match(html, /O&#39;Brien &amp; Co/);
  // Quoted font names must not end the attribute early.
  assert.match(html, /font-family:&quot;Playfair Display Variable&quot;/);
  for (const [, value] of html.matchAll(/style="([^"]*)"/g)) assert.ok(!value.includes("<"), value);
});

test("applyPreset changes the look and keeps the words; fontFamilies lists the faces", () => {
  const d = applyPreset({ title: "T", author: "A", font: "serif" }, "dramatic");
  assert.deepEqual([d.title, d.author, d.font, d.motif, d.border], ["T", "A", "display", "horizon", "none"]);
  assert.deepEqual([...fontFamilies({ font: "editorial" })].sort(), [
    "Cormorant Garamond Variable",
    "Geist Variable",
    "Noto Sans Devanagari Variable",
    "Noto Serif Devanagari Variable",
  ]);
});
