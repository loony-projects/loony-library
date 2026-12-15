# TODO

The roadmap from "works" to "a library people choose to read in".

Priority: **P1** = do next (fixes a real problem or unblocks other work),
**P2** = high value, **P3** = nice to have. Features that already exist
(see [library-features.md](library-features.md)) are listed only where they
need extending.

---

## 1. Book import pipeline

### Tooling
- [x] **P1** Move section splitting into the repo: `npm run organize` reads
  the book's contents page, plans sections, backs up `markdown/`, splits
  chapter folders into section folders, and verifies every page rejoins
  byte-for-byte. (The scripts were throwaway and were lost once.)
- [x] **P1** `book.json` manifest per book: title, subtitle, author(s), slug,
  category, language, edition, year, ISBN, source folder
  (`markdown-cleaned/`). `npm run load` reads it; no more `--title/--author`.
- [x] **P1** `npm run import -- <folder>`: survey every book under a folder,
  dry-run each, print a summary table (chapters, sections, code blocks,
  warnings, missing images), load the clean ones, list the rest.
- [x] **P1** Fix `--reset`: it deletes by **title**, and the two Build-LLM
  editions share one, so resetting one deletes both. Delete by slug.
- [x] **P1** Reload a book in place (keep its id) so readers' progress,
  bookmarks, highlights and reviews survive a re-import. Match sections by
  source file + title.
- [ ] **P2** `npm run survey -- <folder>`: read-only report of layout type
  (page folders / one file per section / flat pages), contents page found or
  not, fenced vs unfenced code, image counts.
- [ ] **P2** Watch mode for a book being organized: re-run dry-run on every
  change and show the outline diff.
- [ ] **P2** Outline diff between two imports of the same book (chapters or
  sections added, removed, renamed, moved).
- [ ] **P3** Import from EPUB directly (it already has structure: spine + nav).
- [ ] **P3** Import from a Git repo of Markdown (mdBook / Docusaurus /
  GitBook layouts), e.g. the Rust Book, Comprehensive Rust source.

### Structure detection
- [x] **P1** Part pages inside a chapter folder (Async Rust, ML in Action)
  should become the part, not a subheading in the chapter's opening.
- [ ] **P2** Use the contents page as a cross-check in folder mode: warn
  when a listed chapter or section has no folder, or a folder isn't listed.
- [ ] **P2** Use the contents page's printed section numbers ("1.1") when the
  page headings don't carry them (Rust Atomics).
- [ ] **P2** Glossary in back pages under another name ("Last Pages" in
  Learning TypeScript) recognized from its `### term` + definition shape and
  loaded into the glossary table.
- [x] **P2** Index pages: say the page numbers don't apply, with a search box
  for the book at the top.
- [ ] **P3** Index pages as a real index: each entry linking to where it's
  discussed (the converted text runs entries together; needs parsing).
- [ ] **P3** Detect and drop running headers/footers and page numbers left by
  the PDF converter.

### Content quality
- [x] **P1** Run the code unmangler during import for books whose code is in
  plain paragraphs (Build-LLM-1); currently a separate manual step.
- [x] **P1** Missing images reported with file and line (about 10 across
  current books), and found by name anywhere under the book folder.
- [ ] **P2** Unmangler for more languages (Rust, TypeScript, Go) using the
  tree-sitter analyzers already in the parser.
- [ ] **P2** Join paragraphs split across page breaks (the `<!-- page N -->`
  seams in the middle of a sentence).
- [x] **P2** Fix bold/italic noise around headings (`## **Title**`) at import.
- [ ] **P2** Footnotes: link `<sup>1</sup>` markers to their notes.
- [ ] **P2** Callouts: turn "Note", "Tip", "Warning" sidebars into styled
  admonition blocks.
- [ ] **P3** Tables broken across pages joined back together.
- [x] **P3** Math (`$…$`) rendered with KaTeX.
- [ ] **P3** Image alt text from figure captions ("Figure 3.2 …").

### Docs
- [x] **P1** Update [migration.md](migration.md) and
  [prompts/organize-book-markdown.md](prompts/organize-book-markdown.md) with
  every supported layout (NN_ page folders, Chapter_NN_ one-file-per-section,
  Front_Matter/End_Matter/LastPages, role folders, parts from the contents
  page, `00_` introductions).

---

## 2. Reading experience

### Code
- [x] **P1** Syntax highlighting matching the colour presets (already there:
  highlight.js with theme tokens, light and dark).
- [x] **P1** Copy button and language label on every code block.
- [ ] **P2** Wrap / horizontal scroll toggle; line numbers on long listings.
- [ ] **P2** "Listing 3.2" captions linked to the code they caption.
- [ ] **P2** Run Python snippets in the browser (Pyodide) and Rust/TS via
  playground links.
- [ ] **P3** Diff view when a listing changes a previous one.
- [ ] **P3** Download all code of a chapter as files.

### Navigation
- [x] **P1** Keyboard shortcuts: `j/k` next/previous section, `/` search,
  `t` toggle sidebar, `?` help.
- [x] **P2** "On this page" mini-outline of a section's subheadings, with
  scroll spy.
- [x] **P2** Progress bar per section (under the header) and per chapter
  (a ring in the sidebar; sections read to the end get a tick). Per device
  (localStorage).
- [x] **P2** Group chapters under their parts in the sidebar: derived from
  the chapters' roles (a part holds the chapters after it), no schema
  change (lib/toc.js groupByParts).
- [x] **P2** Breadcrumbs: Part › Chapter › parent sections, linked (the
  book's title is already in the header).
- [x] **P2** Deep links to a paragraph or code block (copy link on hover;
  `#b-` + the block id's first 8 characters). Republishing a section gives
  its blocks new ids, so older links then open at the top.
- [ ] **P3** The same on touch screens (no hover there).
- [x] **P2** Remember the position inside a section (the block at the top,
  per device); a section read to the end opens at the top again.
- [ ] **P3** Sidebar filter: type to find a chapter or section by name.
- [ ] **P3** Reading time estimate per section and chapter.

### Layout and comfort
- [ ] **P2** Focus mode: hide sidebar and chrome, centered text.
- [ ] **P2** Adjustable content width.
- [x] Image lightbox: click or press Enter on a figure to enlarge it; click
  again for its actual size.
- [ ] **P2** Sepia and high-contrast themes alongside the existing presets.
- [ ] **P3** Two-column layout on wide screens (text + code side by side).
- [ ] **P3** Text-to-speech for prose (Web Speech API), skipping code.

### Mobile and offline
- [x] Mobile layout pass: drawer sidebar (no keyboard pop-up on open),
  larger touch targets on touch screens, edge-to-edge code blocks with a
  Wrap toggle for long lines.
- [ ] **P2** PWA: installable, offline reading of downloaded books (service
  worker + IndexedDB).
- [ ] **P3** Swipe between sections.

---

## 3. Search

- [x] **P1** Replace `ilike '%…%'` over `content::text` (about 65,000
  blocks) with ranked full-text search: `websearch_to_tsquery` + `ts_rank`.
- [x] **P1** Highlighted snippets with `ts_headline`.
- [x] **P2** Section titles count in the in-book search (a title match ranks
  first). Code identifiers (`asyncio.gather`, `Arc::clone`) already match:
  the parser keeps them whole, so `pg_trgm` isn't needed for them.
- [ ] **P3** `pg_trgm` for typo-tolerant title search ("asynchio").
- [x] **P2** Filters in the book's search: this chapter, text only / code
  only.
- [ ] **P3** More filters: category (library search), language of code.
- [x] **P2** Search-as-you-type with keyboard navigation of results.
- [x] **P2** Jump to the matched block in the section, highlighted.
- [x] **P3** Bodo/Devanagari words match as prefixes, so a stem finds its
  suffixed forms ("मोजां" → "मोजांनि", "मोजांयै"); English keeps stemming.
- [ ] **P3** Semantic search with embeddings (pgvector), shared with the AI
  features below.
- [ ] **P3** "Did you mean" and synonyms (JS → JavaScript, k8s → Kubernetes).

---

## 4. AI features (Claude API)

- [ ] **P2** **Ask the book**: retrieve relevant sections (FTS + pgvector),
  answer with linked citations to the sections used.
- [ ] **P2** **Ask the library**: the same across all books ("which books
  explain Rust lifetimes?").
- [ ] **P2** **Explain this code block** in the reader, aware of the
  surrounding section.
- [ ] **P2** **Summarize this chapter / section**, cached per section.
- [ ] **P2** **Quizzes** per chapter (multiple choice + short answer with
  feedback), tied to reading progress.
- [ ] **P3** **Flashcards** with spaced repetition from highlights and key
  terms.
- [ ] **P3** **Explain like I'm new**: rewrite a hard paragraph simply.
- [ ] **P3** **Translate a section** (e.g. into Bodo or Assamese) on demand.
- [ ] **P3** Import assistant: AI proposes the chapter/section split for a
  messy book; a human approves it before anything moves.
- [ ] **P2** Guardrails: cache answers, per-user rate limits and budgets,
  signed-in only, log prompts/answers for review.

---

## 5. Library and discovery

- [x] **P2** Book covers: a designed cover at deploy (`./loony covers`,
  from the book's record), editable in the app's cover designer.
- [x] **P1** Word lookup across every dictionary and glossary (`/lookup`),
  and "Look up" on a selected word in Bodo and Hindi books.
- [ ] **P2** Dictionary and glossary pages: an A-Z (and Devanagari letter)
  jump bar on the long letter pages.
- [ ] **P2** Books without an author (the state textbooks): show the issuing
  board or publisher instead of a gap.
- [ ] **P3** Covers from the book itself: offer its first page image (a
  scanned cover) in the designer.
- [ ] **P2** Book landing page: description, table of contents, stats
  (chapters, pages, code listings), "start reading" / "continue".
- [ ] **P2** Collections / learning paths ("Rust from zero": Comprehensive
  Rust → Async Rust → Rust Atomics).
- [ ] **P2** Tags beyond categories (rust, concurrency, llm, typescript).
- [ ] **P2** Related books ("readers of this also read", same tags).
- [ ] **P3** Editions: link Build-LLM MEAP and 2025 as editions of one book.
- [ ] **P3** "New this week" and "most read" shelves.
- [ ] **P3** Cross-book glossary: one term, every book that defines it.

---

## 6. Personal reading (extend what exists)

- [ ] **P2** Reading stats: streaks, time read, sections finished per week.
- [ ] **P2** Export highlights and notes (Markdown, Obsidian, Readwise).
- [ ] **P2** Notes on code blocks, not only text selections.
- [ ] **P3** Goals ("finish Fluent Python by March") with progress.
- [ ] **P3** Share a highlight as a link or image card.

---

## 7. Community

- [ ] **P3** Public comments / discussion per section, moderated.
- [ ] **P3** Errata reports from readers to editors.
- [ ] **P3** Study groups: shared reading progress for a group.
- [ ] **P3** Public profiles with shelves and reviews (opt-in).

---

## 8. Editors and admin

- [x] **P1** Import-health page per book: diagnostics, missing images, code
  syntax errors, sections with no content.
- [x] **P2** Drafts page (`/drafts`): unpublished books and published books
  with unpublished changes or sections, most recently edited first, with
  "Continue editing" into the section edited last.
- [x] **P2** Editor autosave: a pause in typing saves the draft (one history
  entry per editing session; "Save version" adds its own), and closing,
  reloading or going Back saves what's left.
- [ ] **P2** Upload a book from the browser (zip of `markdown/`), run the
  dry-run, show the outline, then publish.
- [x] **P2** Publish several sections at once (Drafts page: select, or
  select all).
- [x] **P2** Review before publishing: the draft's changes against the
  published text, line by line; discard a draft.
- [ ] **P3** Bulk actions on books: publish/unpublish/delete several.
- [x] **P2** Split a section at a subheading, or merge it into the one
  above, from the outline editor.
- [x] **P2** Recent activity (Drafts page): saves and publishes, by whom,
  from the version history.
- [ ] **P3** Full audit log (renames, reorders, splits, deletes): needs its
  own table.
- [ ] **P3** Roles beyond editor: per-book editors, reviewers.
- [ ] **P3** Scheduled publishing.

---

## 9. Languages and accessibility

- [ ] **P2** UI translation (i18n) — at least English and Bodo, since the
  library already has Bodo and Bodo-glossary categories.
- [x] **P2** Per-book `lang` attribute and fonts for Bodo/Devanagari text.
- [ ] **P2** Accessibility audit (axe in CI): headings order, contrast of all
  12 colour presets, focus styles, screen-reader labels on icon buttons.
- [x] **P3** Dyslexia-friendly font option.

---

## 10. Backend and data

- [x] **P1** Clear the slug → id cache (`backend/src/db.js`) when a book is
  reloaded, so the backend needs no restart after an import.
- [ ] **P2** Pagination on `/api/books` and search.
- [ ] **P2** HTTP caching: ETags / `Cache-Control` on published sections,
  TOC and images.
- [ ] **P2** Serve images resized and as WebP/AVIF; lazy-load in the reader.
- [ ] **P2** Indexes reviewed with `EXPLAIN` on the hot queries (TOC, section,
  search, progress).
- [ ] **P2** Deduplicate images by content hash across books.
- [ ] **P3** OpenAPI spec for the API.
- [ ] **P3** Public read-only API with keys.

---

## 11. Security

- [ ] **P2** Rate limits shared across processes (Postgres or Redis) instead
  of per process.
- [ ] **P2** Security headers (CSP, HSTS, Referrer-Policy) via helmet.
- [ ] **P2** `npm audit` / Dependabot in CI.
- [ ] **P2** Sanitize any HTML that ends up in content blocks.
- [ ] **P3** Two-factor auth for editors.

---

## 12. Testing and CI

- [x] **P1** GitHub Actions: parser tests, backend tests (with a Postgres
  service), frontend lint + build on every push and PR.
- [x] **P1** Playwright smoke test: open a book, expand a chapter, read a
  section, search, sign in.
- [x] **P2** Golden outlines: `./loony book golden` re-parses every loaded
  book and compares it with a local snapshot, so parser changes show their
  effect before a reload.
- [ ] **P3** The same in CI: small excerpts of each book layout checked in as
  fixtures (the local snapshots name private books, so they stay local).
- [ ] **P2** Frontend component tests (Vitest + Testing Library) for TocTree,
  SearchBox, ReadingTools.
- [x] **P2** md-code-unmangler tests in CI.
- [ ] **P3** Visual regression tests for the colour presets.

---

## 13. Operations and deployment

- [ ] **P2** Production deploy guide: Docker Compose on a VPS behind Caddy
  (HTTPS), environment checklist.
- [ ] **P2** Backups: nightly `pg_dump` + `backend/data/images`, restore
  tested.
- [ ] **P2** Structured logging (pino) with request ids; error tracking
  (Sentry).
- [x] **P2** Health and readiness endpoints for Docker (`/api/health`, `/api/ready`).
- [ ] **P3** Metrics: request latency, slow queries, search volume.
- [x] **P3** Object storage (S3-compatible) for images instead of local disk.

---

## 14. Codebase

- [ ] **P2** TypeScript (or JSDoc types + `checkJs`) for backend and parser.
- [ ] **P2** One shared Markdown → blocks parser for import and the editor
  (the backend has its own `parseMarkdown.js`).
- [ ] **P2** Split `buildOutlineByFolders.js` (layouts, matter, parts,
  chapters) into smaller modules now that it handles many layouts.
- [x] **P3** Monorepo tooling (npm workspaces at the root) so one
  `npm install` and `npm test` cover everything.
