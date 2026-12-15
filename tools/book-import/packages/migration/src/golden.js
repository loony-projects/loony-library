import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import "dotenv/config";
import pg from "pg";
import { parseBookDirectory, UsageError } from "@loony-library/markdown-parser";

// Golden outlines: re-parses every loaded book from the folder its last
// import read (import_reports.source_dir) and compares the result with a
// saved snapshot, so a parser change that would alter a book shows up before
// the book is reloaded.
//
// Usage: golden.js [--update] [slug...]
//   (none)     compare each book with its snapshot; exit 1 if any differ
//   --update   (re)write the snapshots from the current parser
//   slug...    only these books
//
// Snapshots are JSON files in GOLDEN_DIR (default: golden/ next to the
// workspace's package.json, gitignored - they name your books). A snapshot
// holds the outline (chapter and section titles), each section's block
// counts by type and a hash of its content, so changed text inside a
// section is caught too. Nothing is written to the book folders.

const MAX_LINES = 12;

function parseArgs(argv) {
  const args = { update: false, slugs: [] };
  for (const arg of argv) {
    if (arg === "--update") args.update = true;
    else if (arg.startsWith("--")) throw new UsageError(`Unknown option ${arg}`);
    else args.slugs.push(arg);
  }
  return args;
}

const hash = (value) => crypto.createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 12);

/** The parts of a parsed book a snapshot keeps (see the header). */
export function snapshotOf(result) {
  return {
    slug: result.book.slug,
    title: result.book.title,
    chapters: result.chapters.map((c) => ({
      title: c.title,
      number: c.number ?? null,
      role: c.role ?? null,
      sections: c.sections.map((s) => {
        const types = {};
        for (const b of s.blocks) types[b.block_type] = (types[b.block_type] ?? 0) + 1;
        return {
          title: s.title,
          numbering: s.numbering ?? null,
          blocks: s.blocks.length,
          types,
          hash: hash(s.blocks.map((b) => [b.block_type, b.content])),
        };
      }),
    })),
  };
}

const sectionKey = (c, s) => `${c.title} › ${s.numbering ? `${s.numbering} ` : ""}${s.title}`;

function typeChanges(before, after) {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names]
    .filter((t) => (before[t] ?? 0) !== (after[t] ?? 0))
    .map((t) => `${t} ${before[t] ?? 0}→${after[t] ?? 0}`)
    .join(", ");
}

/** Differences between two snapshots, as readable lines (empty: the same). */
export function compareSnapshots(before, after) {
  const lines = [];
  if (before.title !== after.title) lines.push(`title: "${before.title}" → "${after.title}"`);
  const chapters = (snap) => snap.chapters.map((c) => c.title);
  const was = chapters(before), now = chapters(after);
  for (const t of was.filter((t) => !now.includes(t))) lines.push(`chapter removed: ${t}`);
  for (const t of now.filter((t) => !was.includes(t))) lines.push(`chapter added: ${t}`);
  if (!lines.some((l) => l.startsWith("chapter")) && was.join("\n") !== now.join("\n")) lines.push("chapters reordered");

  const sections = (snap) => new Map(snap.chapters.flatMap((c) => c.sections.map((s) => [sectionKey(c, s), s])));
  const oldSections = sections(before), newSections = sections(after);
  for (const key of oldSections.keys()) if (!newSections.has(key)) lines.push(`section removed: ${key}`);
  for (const key of newSections.keys()) if (!oldSections.has(key)) lines.push(`section added: ${key}`);
  for (const [key, s] of newSections) {
    const old = oldSections.get(key);
    if (!old || old.hash === s.hash) continue;
    const types = typeChanges(old.types, s.types);
    lines.push(`section changed: ${key}${types ? ` (${types})` : " (text)"}`);
  }
  return lines;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.DATABASE_URL) throw new UsageError("DATABASE_URL is not set in tools/book-import/.env (see .env.example)");
  const dir = path.resolve(process.env.GOLDEN_DIR || "golden");

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  let books;
  try {
    ({ rows: books } = await client.query(
      `select b.slug, r.source_dir from books b join import_reports r on r.book_id = b.id
       where cardinality($1::text[]) = 0 or b.slug = any($1) order by b.slug`,
      [args.slugs],
    ));
  } finally {
    await client.end();
  }
  const unknown = args.slugs.filter((s) => !books.some((b) => b.slug === s));
  if (unknown.length) throw new UsageError(`No import recorded for: ${unknown.join(", ")}`);

  fs.mkdirSync(dir, { recursive: true });
  const tally = { same: 0, changed: 0, written: 0, missing: 0, skipped: 0 };
  for (const { slug, source_dir: sourceDir } of books) {
    if (!sourceDir || !fs.existsSync(sourceDir)) {
      console.log(`- ${slug}: source folder missing (${sourceDir ?? "not recorded"}), skipped`);
      tally.skipped++;
      continue;
    }
    let snap;
    try {
      snap = snapshotOf(parseBookDirectory(sourceDir));
    } catch (err) {
      console.log(`✗ ${slug}: doesn't parse: ${err.message}`);
      tally.changed++;
      continue;
    }
    const file = path.join(dir, `${slug}.json`);
    if (args.update) {
      fs.writeFileSync(file, `${JSON.stringify(snap, null, 1)}\n`);
      tally.written++;
      continue;
    }
    if (!fs.existsSync(file)) {
      console.log(`? ${slug}: no snapshot yet (run with --update)`);
      tally.missing++;
      continue;
    }
    const diff = compareSnapshots(JSON.parse(fs.readFileSync(file, "utf8")), snap);
    if (!diff.length) {
      tally.same++;
      continue;
    }
    tally.changed++;
    console.log(`✗ ${slug}: ${diff.length} difference${diff.length === 1 ? "" : "s"}`);
    for (const line of diff.slice(0, MAX_LINES)) console.log(`    ${line}`);
    if (diff.length > MAX_LINES) console.log(`    … and ${diff.length - MAX_LINES} more`);
  }

  if (args.update) console.log(`Wrote ${tally.written} snapshot(s) to ${dir}${tally.skipped ? `; ${tally.skipped} skipped` : ""}.`);
  else {
    console.log(
      `${tally.same} unchanged, ${tally.changed} changed` +
        (tally.missing ? `, ${tally.missing} without a snapshot` : "") +
        (tally.skipped ? `, ${tally.skipped} skipped` : "") +
        ` (snapshots in ${dir}).`,
    );
    if (tally.changed) process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof UsageError ? `Error: ${err.message}` : err);
    process.exitCode = err instanceof UsageError ? 2 : 1;
  });
}
