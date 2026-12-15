# Prompt: deploy a new book into the library

Takes a book folder (Markdown converted from a PDF, organized or not) to a
published book with a cover, checked page by page the way a reader would
see it. Copy everything below the line into Claude Code, opened at the repo
root, and fill in the first two lines.

---

Book folder: `<PATH TO BOOK FOLDER>`
Publish when loaded: `<yes / no - leave it as a draft for editors>`

Deploy this book into Loony Library. Work through the steps in order and
stop at the one checkpoint (step 4) for my go-ahead.

## Rules

- Never change the book's text: nothing under `markdown/` is edited. Fix
  problems through `book.json`, the organizer, or by telling me. If the
  Markdown itself is broken, say where and stop.
- Never print values from any `.env` file.
- If the slug is already in the library, this is a reload, not a new book.
  Before reloading, check for editors' work: sections with a saved draft
  (`draft_markdown`), or revisions made in the app. If there is any, stop
  and tell me, because a reload would replace it.
- Don't commit or push unless I ask.

## 1. Look at the folder

Find `book.json`, `markdown/` (or `markdown-cleaned/`), any
`*_metadata.json`, the images, and the contents page. Read the front pages
for the title, author, publisher, edition, year and language. Note whether
code listings came out as plain paragraphs (then `unmangle` in `book.json`
is needed).

## 2. Write or complete `book.json`

Fields are listed in `docs/migration.md` ("Book metadata"). Fill them from
the book's own front pages, never guessed:

- `title`, `slug` (lowercase, hyphens), `author`, `publisher`, `edition`,
  `year`;
- `language` (`en`, `brx` for Bodo, `hi`);
- `series` and `volume` for a series (all classes of one textbook). The
  series picks the cover palette, so a series shares one look;
- `category`: an existing category slug. List them with
  `curl -s localhost:4000/api/categories`, and ask me if none fits;
- `publish` from the line above.

Ask me only for what the book doesn't say.

## 3. Dry run, and read it as a reader would

Run `./loony book dry-run --book <folder>` and read
`tools/book-import/book-output.md`. Check and report:

- errors and warnings, missing images, code blocks with no language;
- the outline: front matter first, then parts, chapters, appendices and
  back matter, each with the right role. If chapters are folders of pages
  without sections, try `./loony book organize --book <folder>` (then
  `--apply`);
- where "Start reading" will land: the preface or introduction if the book
  has one, else chapter 1. It shouldn't be a copyright or contents page;
- pages that only repeat the app: "Cover", "Contents" and "Chapters"
  sections in the front matter, and an "Index" of page numbers. List them;
  don't remove anything;
- for a dictionary or glossary, the number of terms found;
- anything a reader would find odd: empty headings, one-word chapters,
  running headers or page numbers left in the text, titles in capitals.

## 4. Checkpoint: wait for me

Give me a short summary: the title and metadata, chapters, sections and
terms, the problems found with what you changed or suggest, and the
`book.json` you'll load with. Wait for my go-ahead before loading.

## 5. Load

Make sure the backend is running (`./loony status`; `./loony start` if
not). Then run `./loony book load --book <folder>` (`reload` if it's
already there and step 1's check was clean). Loading finishes by drawing
the cover. Confirm the output says it was drawn; if it failed, run
`./loony covers <slug>`.

## 6. Check it in the app

Open the book on the dev server (`http://localhost:5173/<slug>`). Use
Playwright screenshots if you can't look at it yourself, and check:

- the title page: the cover reads well, with no clipped title, a sensible
  top line, the right author and imprint. "Start reading" goes to the
  right page, and the contents look right;
- the sidebar: front matter is quiet and first, parts and chapters are in
  order, and one-page chapters are direct links;
- a few pages in the middle: text, code (language and highlighting),
  images, tables and math;
- search inside the book finds a phrase from a late chapter;
- for a Bodo or Hindi book: selecting a word shows "Look up". For a
  dictionary or glossary: the Word lookup page (`/lookup`) finds one of its
  terms.

If the automatic cover reads badly, fix the metadata (for example `series`
or `edition`) and redraw with `./loony covers --force <slug>`, or tell me
to adjust it in the cover designer (`/cover-designer/<slug>`).

## 7. Snapshot

Run `./loony book golden --update <slug>`, then `./loony book golden <slug>`
to confirm it passes. The snapshot is what later parser changes are checked
against.

## 8. Report

End with:

- what was loaded (link to the title page), and whether it's published or
  a draft;
- what you fixed and how;
- what's left for me: duplicate pages to hide, a cover to adjust, text
  problems in the Markdown;
- the files changed in the repo (the golden snapshot) for me to commit.
