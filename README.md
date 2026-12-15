# Loony Library

A general-purpose reading platform for turning static markdown books into a searchable web app — any book, any language, any community. The library holds many books side by side, each with its own outline, content, glossary, and full-text search.

**Stack:** React (Vite) frontend → Node.js/Express API → PostgreSQL.

```
React SPA  →  Node.js/Express API  →  PostgreSQL
(reader)      (REST, JSON)             (content + full-text search)
                    │
                    └── static file storage for /images
```

## Project layout

- [tools/book-import/](tools/book-import/) — npm workspace, run once per book (or on reload): [packages/markdown-parser](tools/book-import/packages/markdown-parser/) parses a book's markdown source into an outline, [packages/migration](tools/book-import/packages/migration/) loads it into the Postgres schema
- [tools/md-code-unmangler/](tools/md-code-unmangler/) — repairs code blocks mangled by PDF-to-Markdown conversion; used by the parser
- [backend/](backend/) — Express API serving book content, TOC, search, glossary/symbols out of Postgres
- [frontend/](frontend/) — React reader: library landing page, sidebar table of contents, section pages, search
- [e2e/](e2e/) — Playwright browser tests (`./loony e2e`)
- [docker/](docker/) — Dockerfiles, nginx config and `docker-compose.yml`
- [docs/](docs/) — design notes, ER diagram, and migration details
- [scripts/](scripts/) — `book.sh` and `unmangle.sh`: run the tools from anywhere (also `npm run book:*` / `npm run unmangle`)
- [loony](loony) — dev script: start/stop services, load books, run tests (`./loony help`)

## Quick start

See [docs/dev_setup.md](docs/dev_setup.md) for the full walkthrough. In short:

```sh
# 0. Dependencies: one npm workspace, one node_modules at the root
npm install              # or ./loony install (also fetches Playwright's Chromium)

# 1. Database (once per book — see docs/migration.md)
createdb loony_library
cp backend/.env.example backend/.env && (cd backend && npm run migrate)   # creates the schema
cp tools/book-import/.env.example tools/book-import/.env
# set UPLOAD_BOOK_PATH in tools/book-import/.env to the book's Markdown directory, then:
./loony book load

# 2. Backend
(cd backend && npm start)                                   # http://localhost:4000

# 3. Frontend
cp frontend/.env.example frontend/.env && (cd frontend && npm run dev)   # http://localhost:5173
```

Every part is a workspace of the root [package.json](package.json): install
only from the root (`npm install`, or `npm install <pkg> -w backend` to add a
dependency to one part). Local packages such as the markdown parser are
linked, not copied.

Open `http://localhost:5173` — it lists every loaded book; picking one opens its reader with a sidebar table of contents, full-text search, and a glossary/abbreviations page.

## Docker

Everything in containers - Postgres, the API and the built frontend:

```sh
cd docker
cp .env.example .env              # set POSTGRES_PASSWORD (and the loony-auth client, for sign-in)
docker compose up -d --build      # frontend http://localhost:8080, API http://localhost:4000
docker compose down               # stop; data stays in the db-data / backend-data volumes
```

The backend applies `backend/migrations` every time it starts, so a fresh
database gets the whole schema on first start. Load a book from its Markdown
directory on this machine (a missing directory is an error, never created),
from `docker/`:

```sh
BOOK_DIR=/home/me/.output/Kotlin/Kotlin/markdown \
  docker compose run --rm import --category programming-languages --publish
docker compose restart backend    # after reloading a book that was already there
```

`VITE_API_URL` is compiled into the frontend image - rebuild after changing it.
Files: [docker/](docker/) ([docker-compose.yml](docker/docker-compose.yml), [.env.example](docker/.env.example)).

For running without Docker, `./loony start` / `./loony stop` / `./loony status` run
the dev servers (`./loony help` lists every command) - see [docs/dev_setup.md](docs/dev_setup.md#starting-and-stopping).

## Adding a book

The platform is book-agnostic: a book is just a directory of Markdown (e.g. pdf-to-md output). Point the loader at it — chapters and sections come from its organized folders (see [docs/prompts/organize-book-markdown.md](docs/prompts/organize-book-markdown.md)) or, for flat pages, from the book's own contents page; title and slug come from the directory. A book without a contents page is reported ("Chapters weren't found") instead of being imported. See [docs/migration.md](docs/migration.md).

## Running the tools

The tools under `tools/` run from the repo root, through [scripts/](scripts/),
`npm run` or `./loony` (all three run the same script):

```sh
# book-import: the book is UPLOAD_BOOK_PATH (tools/book-import/.env), or --book DIR for one run
npm run book:dry-run -- --book ~/Books/Programming_Languages/AI_ML_LLM/Build-LLM-2/markdown
npm run book:load -- --category programming-languages --publish
npm run book:reload              # also book:organize, book:import <folder> [--apply]
npm run book:golden              # re-parse every loaded book, compare with its snapshot (--update to save)
scripts/book.sh --help

# md-code-unmangler: repair flattened code listings (writes a cleaned copy next to the input)
npm run unmangle -- --lang java --path Books/Programming_Languages/Java/Java-Ninth-Edition/markdown --dry-run
scripts/unmangle.sh --help
```

`./loony book <command>` and `./loony unmangle` are the same commands.

## Docs

- [docs/app_idea.md](docs/app_idea.md) — overall design and database schema
- [docs/er_diagram.md](docs/er_diagram.md) — entity-relationship diagram
- [docs/migration.md](docs/migration.md) — how markdown books are parsed into the schema
- [docs/dev_setup.md](docs/dev_setup.md) — running the full stack locally

## Accounts, discovery, editing, and reading tools

See [Library features and setup](docs/library-features.md) for the database
upgrade, editor account setup, draft workflow, personal reading features,
exports, and validation commands. Existing installations must run
`npm run migrate` from `backend/` before starting the updated API.
