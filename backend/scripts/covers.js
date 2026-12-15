// Gives books a designed cover: picks a template from the book's own record
// (frontend/src/lib/coverDesign.js), draws it in headless Chromium, and
// stores the PNG in the image store (covers/<slug>-<hash>.png, with its
// design beside it as covers/<slug>.design.json so the app's cover designer
// can open it again). Run after a book is deployed - scripts/book.sh does it
// after `book load` and `book import --apply`.
//
// Usage: ./loony covers [--dry-run] [--force] [--out DIR] [slug...]
//   (no slugs)  every book that has no cover yet
//   slug...     only these books; ones that already have a cover are skipped
//   --force     redraw even a book that has a cover, from a fresh automatic
//               design (an editor's saved design is replaced)
//   --dry-run   list what would be drawn, change nothing
//   --out DIR   write the PNGs to DIR only; the store and database are not
//               touched (to look before deploying)
//
// Needs Playwright's Chromium (./loony install). An editor's own design is
// kept: without --force a book with a cover is never redrawn.
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pool } from "../src/db.js";
import { imageStore } from "../src/imageStore.js";
import { autoDesign, cleanDesign, coverHtml, fitCover, COVER_WIDTH, COVER_HEIGHT } from "../../frontend/src/lib/coverDesign.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCALE = 3; // 1200 x 1800 px
const USAGE = "Usage: ./loony covers [--dry-run] [--force] [--out DIR] [slug...]";

const args = process.argv.slice(2);
const opts = { dryRun: false, force: false, out: null, slugs: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--dry-run") opts.dryRun = true;
  else if (a === "--force") opts.force = true;
  else if (a === "--out") opts.out = args[++i];
  else if (a.startsWith("--out=")) opts.out = a.slice(6);
  else if (a === "-h" || a === "--help") {
    console.log(USAGE);
    process.exit(0);
  } else if (a.startsWith("-")) {
    console.error(`Unknown option ${a}. ${USAGE}`);
    process.exit(2);
  } else opts.slugs.push(a);
}
if (opts.out === undefined || opts.out === "") {
  console.error(`--out needs a directory. ${USAGE}`);
  process.exit(2);
}

// The fonts the designs use, from the frontend's @fontsource packages.
const FONT_CSS = [
  "playfair-display/index.css",
  "cormorant-garamond/index.css",
  "cormorant-garamond/wght-italic.css",
  "cinzel/index.css",
  "montserrat/index.css",
  "space-grotesk/index.css",
  "geist/index.css",
  "noto-serif-devanagari/index.css",
  "noto-sans-devanagari/index.css",
];
function fontLinks() {
  return FONT_CSS.map((f) => {
    const file = [path.join(ROOT, "node_modules/@fontsource-variable", f), path.join(ROOT, "frontend/node_modules/@fontsource-variable", f)].find((p) =>
      fs.existsSync(p),
    );
    if (!file) throw new Error(`font stylesheet missing: @fontsource-variable/${f} (run ./loony install)`);
    return `<link rel="stylesheet" href="${pathToFileURL(file)}">`;
  }).join("\n");
}

async function books() {
  const { rows } = await pool.query(
    `select b.slug, b.title, b.author, b.publisher, b.edition, b.published_year, b.series, b.volume, b.language, b.cover_image,
            c.slug as category_slug, c.name as category_name
       from books b left join categories c on c.id = b.category_id
      where ($1::text[] is null and b.cover_image is null) or b.slug = any($1::text[])
      order by b.created_at`,
    [opts.slugs.length ? opts.slugs : null],
  );
  const found = new Set(rows.map((r) => r.slug));
  for (const s of opts.slugs) if (!found.has(s)) console.error(`  no book with slug "${s}"`);
  return { rows, missing: opts.slugs.filter((s) => !found.has(s)).length };
}

// The design saved by an earlier run or by the app's designer, unless --force
// asks for a fresh automatic one.
async function designFor(book) {
  if (!opts.force) {
    const saved = await imageStore().get("covers", `${book.slug}.design.json`);
    if (saved) {
      try {
        return cleanDesign(JSON.parse(saved.toString("utf8")));
      } catch {
        /* unreadable: start again */
      }
    }
  }
  return autoDesign(book);
}

async function launch() {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    throw new Error("Playwright isn't installed here (it's a backend dev dependency): run ./loony install");
  }
  try {
    return await chromium.launch();
  } catch (e) {
    throw new Error(`Chromium didn't start (${e.message.split("\n")[0]}). ./loony install fetches it.`);
  }
}

async function main() {
  const { rows, missing } = await books();
  const todo = rows.filter((b) => opts.force || opts.out || !b.cover_image);
  for (const b of rows) if (!todo.includes(b)) console.log(`  ${b.slug}: has a cover already (--force to redraw)`);
  if (!todo.length) {
    console.log("covers: nothing to draw");
    return missing ? 1 : 0;
  }
  console.log(`covers: ${todo.length} book(s)${opts.out ? ` -> ${opts.out}` : opts.dryRun ? " (dry run)" : ` -> ${imageStore().where("covers")}`}`);
  if (opts.dryRun) {
    for (const b of todo) {
      const d = await designFor(b);
      console.log(`  ${b.slug}: ${d.preset}, ${d.font}, ${d.motif}, ${d.bg}/${d.accent}`);
    }
    return missing ? 1 : 0;
  }

  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "loony-covers-"));
  const page0 = path.join(tmp, "cover.html");
  await fsp.writeFile(
    page0,
    `<!doctype html><html><head><meta charset="utf-8">${fontLinks()}
     <style>html,body{margin:0;background:transparent}</style></head><body><div id="root"></div></body></html>`,
  );
  if (opts.out) await fsp.mkdir(opts.out, { recursive: true });

  const browser = await launch();
  let failed = missing;
  try {
    const page = await browser.newPage({ viewport: { width: COVER_WIDTH, height: COVER_HEIGHT }, deviceScaleFactor: SCALE });
    await page.goto(pathToFileURL(page0).href);
    for (const book of todo) {
      try {
        const design = await designFor(book);
        await page.evaluate((html) => {
          document.getElementById("root").innerHTML = html;
          document.body.offsetHeight; // lay out, so the fonts it needs start loading
          return document.fonts.ready;
        }, coverHtml(design));
        await page.evaluate(fitCover, await page.$("#root"));
        const png = await (await page.$("[data-cover]")).screenshot({ type: "png" });

        if (opts.out) {
          await fsp.writeFile(path.join(opts.out, `${book.slug}.png`), png);
          console.log(`  ${book.slug}: ${design.preset} -> ${book.slug}.png`);
          continue;
        }
        const name = `${book.slug}-${createHash("sha1").update(png).digest("hex").slice(0, 10)}.png`;
        await imageStore().put("covers", name, png);
        await imageStore().put("covers", `${book.slug}.design.json`, Buffer.from(JSON.stringify(design)));
        // An editor may have saved a cover meanwhile: only --force replaces one.
        const { rowCount } = await pool.query("update books set cover_image = $2 where slug = $1 and (cover_image is null or $3)", [
          book.slug,
          name,
          opts.force,
        ]);
        console.log(`  ${book.slug}: ${rowCount ? `${design.preset} -> ${name}` : "got a cover meanwhile, left alone"}`);
      } catch (e) {
        failed++;
        console.error(`  ${book.slug}: failed: ${e.message || e}`);
      }
    }
  } finally {
    await browser.close();
    await fsp.rm(tmp, { recursive: true, force: true });
  }
  return failed ? 1 : 0;
}

main()
  .then((code) => (process.exitCode = code))
  .catch((e) => {
    console.error(`covers: ${e.message || e}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
