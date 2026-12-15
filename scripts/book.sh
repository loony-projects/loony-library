#!/usr/bin/env bash
# Runs a book-import command (tools/book-import) from anywhere in the repo.
#
#   scripts/book.sh <command> [--book DIR] [args...]
#
# Commands (args go to the tool, see docs/migration.md):
#   dry-run    Parse the book and write tools/book-import/book-output.md (no database)
#   load       Load it into the library (--reset: replace it, --category SLUG, --publish)
#   reload     Re-import it, keeping readers' notes and progress
#   organize   Split chapter folders into sections (--apply to write)
#   import     Check every book under a folder: import <folder> [--apply]
#   golden     Re-parse every loaded book and compare it with its saved snapshot
#              (--update: save new snapshots; slugs: only those books)
#
# After `load`, and `import --apply`, books without a cover get a designed one
# (./loony covers; --no-cover skips it). A failed cover doesn't fail the load.
#
# The book is UPLOAD_BOOK_PATH from tools/book-import/.env, unless --book DIR
# gives one for this run only (the .env file is not changed). DATABASE_URL
# also comes from that .env file.
#
# Examples:
#   scripts/book.sh dry-run --book ~/Books/Programming_Languages/AI_ML_LLM/Build-LLM-2/markdown
#   scripts/book.sh load --category programming-languages --publish
#   npm run book:reload -- --book ~/Books/Programming_Languages/Java/Java-Ninth-Edition/markdown-library
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOL_DIR="$ROOT/tools/book-import"

usage() { sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d; s/^# \{0,1\}//'; }
die() { echo "book: $*" >&2; exit 2; }

cmd="${1:-}"
[ "$#" -gt 0 ] && shift
case "$cmd" in
  dry-run | load | reload | organize | import | golden) ;;
  -h | --help | help) usage; exit 0 ;;
  "") usage >&2; exit 2 ;;
  *) die "unknown command '$cmd' (dry-run, load, reload, organize, import, golden)" ;;
esac

args=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    --book) [ "$#" -ge 2 ] || die "--book needs a directory"; book="$2"; shift 2 ;;
    --book=*) book="${1#--book=}"; shift ;;
    --no-cover) no_cover=1; shift ;;
    *) args+=("$1"); shift ;;
  esac
done

if [ -n "${book:-}" ]; then
  [ -d "$book" ] || die "not a directory: $book"
  # Absolute, since the tool runs from tools/book-import.
  UPLOAD_BOOK_PATH="$(cd "$book" && pwd)"
  export UPLOAD_BOOK_PATH
fi

[ -d "$ROOT/node_modules" ] || die "dependencies missing - run 'npm install' at the repo root"

# New books get a cover once they're in the library.
wants_cover=""
case "$cmd" in
  load) wants_cover=1 ;;
  import)
    for a in "${args[@]}"; do
      if [ "$a" = "--apply" ]; then wants_cover=1; fi
    done
    ;;
esac
if [ -z "$wants_cover" ] || [ -n "${no_cover:-}" ]; then
  cd "$TOOL_DIR"
  exec npm run --silent "$cmd" -- "${args[@]}"
fi

(cd "$TOOL_DIR" && npm run --silent "$cmd" -- "${args[@]}")
echo
if ! (cd "$ROOT/backend" && npm run --silent covers); then
  echo "book: the load worked, but drawing covers didn't - run ./loony covers to retry" >&2
fi
