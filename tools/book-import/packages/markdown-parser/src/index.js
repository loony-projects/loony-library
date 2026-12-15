import fs from "node:fs";
import path from "node:path";
import { buildOutlineByToc, slugify } from "./buildOutlineByToc.js";
import { buildOutlineByFolders, hasBookFolders } from "./buildOutlineByFolders.js";
import { findManifest, ManifestError } from "./manifest.js";
import { UsageError } from "./errors.js";
import { normalizeGlossary } from "./glossaryBook.js";
import { parseFile } from "./parseFile.js";
import { collectTerms } from "./extractTermList.js";
import { finalizeOutline } from "./finalize.js";
import { createDiagnostics } from "./diagnostics.js";
import "./analysis/index.js"; // registers the built-in analyzers before any parse

// Pipeline (see docs/migration.md):
//   1 ingestion (markdown.js) -> 2+4 traversal/blocks (parseFile.js)
//   -> 3 structure from the contents page (toc.js, buildOutlineByToc.js)
//   -> 5 references (extractTermList.js)
//   -> 6 code index (finalize.js, languages.js) -> 7 diagnostics
//   -> 8 result { book, chapters, glossary, symbols, codeBlocks, diagnostics }
//   and, optionally and asynchronously, 6c analyzeCodeBlocks (analysis/).

export { parseFile, extractItems, astOf } from "./parseFile.js";
export { subheadingContent } from "./headings.js";
export { buildOutlineByToc, buildOutlineByFolders, slugify };
export { readTableOfContents } from "./toc.js";
export { extractTermList, extractTermEntries, collectTerms, termKey } from "./extractTermList.js";
export { registerLanguage, normalizeLanguage, parseFenceInfo, getLanguage, listLanguages } from "./languages.js";
export { analyzeCodeBlocks, registerAnalyzer, unregisterAnalyzer, getAnalyzer, hasAnalyzer } from "./analysis/index.js";
export { formatDiagnostic, countBySeverity, printDiagnostics } from "./diagnostics.js";
export { countBlocks, summarize } from "./stats.js";
export { renderBookMarkdown } from "./bookOutput.js";
export { ROLES, normalizeRole } from "./roles.js";
export { parseHeadingText } from "./headings.js";
export { findManifest, readManifest, ManifestError, MANIFEST_FIELDS } from "./manifest.js";
export { unmangleBook } from "./unmangle.js";

// A book is a directory of Markdown - typically pdf-to-md output
// (<name>_page_NNNN.md files, <name>_metadata.json, images/). Everything
// about the book comes from that directory; there is no per-book config.
//
// Structure comes from what the book states, never from guessing:
//   - organized into numbered folders (NN_FrontPages, NN_<Chapter>/NN_<Section>,
//     NN_BackPages - see docs/prompts/organize-book-markdown.md): the
//     folders are the chapters and sections (buildOutlineByFolders.js);
//   - otherwise every *.md directly in it is a page, in numeric-aware name
//     order ("page_2" before "page_10"), and chapters come only from the
//     book's own contents page (toc.js); without one the result has no
//     chapters and a toc.not_found error.

function readMetadataName(sourceDir, files, diagnostics) {
  const metaFile = files.find((f) => f.endsWith("_metadata.json"));
  if (!metaFile) return null;
  try {
    const name = JSON.parse(fs.readFileSync(path.join(sourceDir, metaFile), "utf8"))?.pdf?.name;
    return typeof name === "string" && name.trim() ? name.replace(/\.pdf$/i, "") : null;
  } catch (err) {
    diagnostics.warning("source.bad_metadata", `${metaFile} is not valid JSON (${err.message}); title taken from the folder name.`, {
      file: metaFile,
    });
    return null;
  }
}

// Title: the PDF name from <name>_metadata.json, else the folder name (its
// parent's when the folder is just "markdown"), underscores as spaces.
// Book metadata: overrides (command-line flags) win over book.json, which
// wins over what the directory says (<name>_metadata.json, folder name).
function bookMetadata(sourceDir, files, overrides, diagnostics, manifest = {}) {
  const folder = /^markdown(?:[-_].*)?$/i.test(path.basename(sourceDir)) ? path.basename(path.dirname(sourceDir)) : path.basename(sourceDir);
  const title = overrides.title ?? manifest.title ?? (readMetadataName(sourceDir, files, diagnostics) ?? folder).replace(/_+/g, " ").trim();
  const pick = (field, from = field) => overrides[field] ?? manifest[from] ?? null;
  return {
    slug: overrides.slug ?? manifest.slug ?? slugify(title),
    title,
    author: pick("author"),
    publisher: pick("publisher"),
    isbn: pick("isbn"),
    edition: pick("edition"),
    published_year: pick("published_year", "year"),
    language: pick("language"),
    series: pick("series"),
    volume: pick("volume"),
    category: pick("category"),
    publish: overrides.publish ?? manifest.publish ?? null,
    sourceDir,
  };
}

export { UsageError } from "./errors.js";

// The book to parse is always UPLOAD_BOOK_PATH from tools/book-import/.env.
export function bookDirFromEnv() {
  const dir = process.env.UPLOAD_BOOK_PATH?.trim();
  if (!dir) throw new UsageError("UPLOAD_BOOK_PATH is not set. Put the book's Markdown directory in tools/book-import/.env, e.g. UPLOAD_BOOK_PATH=/home/me/.output/NodeJs/Beginning_Nodejs/markdown");
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new UsageError(`UPLOAD_BOOK_PATH in tools/book-import/.env is not a directory: ${dir}`);
  }
  return dir;
}

/**
 * Parses a book's Markdown directory into the outline the migration package
 * loads into Postgres. Synchronous; code blocks come back with
 * analysisStatus "unanalysed" - run analyzeCodeBlocks() for syntax analysis.
 *   overrides: { title?, slug?, author? } - otherwise derived from the directory.
 */
export function parseBookDirectory(dir, overrides = {}) {
  if (!dir) throw new Error("A Markdown directory is required");
  let sourceDir = path.resolve(dir);
  if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
    throw new Error(`Not a directory: ${sourceDir}`);
  }
  // book.json, next to markdown/: metadata, and which Markdown folder to read.
  const manifest = findManifest(sourceDir);
  const source = manifest?.data.source ?? (manifest?.data.unmangle ? "markdown-cleaned" : null);
  if (source && manifest.bookDir === sourceDir) {
    sourceDir = path.resolve(manifest.bookDir, source);
    if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
      throw new ManifestError(
        manifest.data.unmangle && !manifest.data.source
          ? `${manifest.file}: ${sourceDir} doesn't exist yet - the import commands create it ("unmangle")`
          : `${manifest.file}: "source" is not a directory: ${sourceDir}`
      );
    }
  }
  // pdf-to-md lays a book out as <book>/{<book>.pdf, markdown/, pages/}:
  // given the book folder itself, read its markdown/ subfolder.
  const hasMarkdown = (d) => fs.readdirSync(d).some((f) => f.endsWith(".md"));
  const markdownDir = path.join(sourceDir, "markdown");
  const markdownIsDir = fs.existsSync(markdownDir) && fs.statSync(markdownDir).isDirectory();
  if (markdownIsDir && !hasBookFolders(sourceDir) && (!hasMarkdown(sourceDir) || hasBookFolders(markdownDir))) {
    sourceDir = markdownDir;
  }
  const diagnostics = createDiagnostics();
  if (manifest) diagnostics.info("book.manifest", `Book metadata from ${manifest.file}.`, {});
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  const book = bookMetadata(sourceDir, entries.map((e) => e.name), overrides, diagnostics, manifest?.data);

  if (hasBookFolders(sourceDir)) {
    const chapters = buildOutlineByFolders(sourceDir, { diagnostics });
    const terms = manifest?.data.glossary ? normalizeGlossary(chapters, diagnostics) : [];
    return assemble(book, chapters, diagnostics, terms);
  }

  const files = entries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (!files.length) {
    diagnostics.error("source.empty", "The book directory has no Markdown (.md) files.", {});
    return assemble(book, [], diagnostics);
  }
  const sources = files.map((file) => ({ file, source: fs.readFileSync(path.join(sourceDir, file), "utf8") }));
  const chapters = buildOutlineByToc(parseSources(sources, diagnostics), { diagnostics });
  return assemble(book, chapters, diagnostics);
}

function parseSources(sources, diagnostics) {
  return sources.map(({ file, source }) => ({ file, items: parseFile(source, { file, diagnostics }) }));
}

// Glossary and symbol entries come from elements whose role is glossary /
// symbols - a contents entry titled "Glossary", "Abbreviations" or
// "Symbols" (see finalize.js / extractTermList.js).
function buildReferences(termSources, diagnostics) {
  const glossary = collectTerms(termSources.glossary, { kind: "glossary", diagnostics });
  // Symbols are compared case-sensitively ("N" and "n" are different symbols).
  const symbols = collectTerms(termSources.symbols, { kind: "symbols", caseSensitive: true, diagnostics }).map(
    ({ term, expansion, ...rest }) => ({ symbol: term, description: expansion, ...rest })
  );
  return { glossary, symbols };
}

function assemble(book, chapters, diagnostics, extraTerms = []) {
  const { codeBlocks, termSources } = finalizeOutline(chapters, { diagnostics });
  termSources.glossary.push(...extraTerms);
  const { glossary, symbols } = buildReferences(termSources, diagnostics);
  return { book, chapters, glossary, symbols, codeBlocks, diagnostics: diagnostics.list };
}

/**
 * Parses a book given as Markdown pages in memory (no filesystem), with the
 * same rules as parseBookDirectory: chapters come only from a contents page.
 *   pages:    [{ file, source }] in reading order
 *   metadata: book metadata to return as result.book
 */
export function parseBookPages(pages, metadata = {}) {
  const diagnostics = createDiagnostics();
  const chapters = pages.length
    ? buildOutlineByToc(parseSources(pages, diagnostics), { diagnostics })
    : (diagnostics.error("source.empty", "No Markdown pages given.", {}), []);
  return assemble({ ...metadata }, chapters, diagnostics);
}
