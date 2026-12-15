#!/usr/bin/env bash
# Runs md-code-unmangler (tools/md-code-unmangler) from anywhere in the repo:
# repairs code listings that PDF-to-Markdown conversion flattened, writing a
# cleaned copy next to the input folder (the originals are never changed).
#
#   scripts/unmangle.sh --lang LANG [--path DIR] [options]
#
# LANG is the book's code language: rust, js, java, sql or py. Folders are
# absolute or relative to $HOME. Defaults can live in
# tools/md-code-unmangler/.env (see its .env.example). --help lists every
# option; see tools/md-code-unmangler/README.md.
#
# Examples:
#   scripts/unmangle.sh --lang java --path Books/Programming_Languages/Java/Java-Ninth-Edition/markdown --dry-run
#   scripts/unmangle.sh --lang py --path ~/Books/Programming_Languages/AI_ML_LLM/Build-LLM-2/markdown
#   npm run unmangle -- --lang py --path Books/Programming_Languages/AI_ML_LLM/Build-LLM-2/markdown --dry-run
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

exec node "$ROOT/tools/md-code-unmangler/index.cjs" "$@"
