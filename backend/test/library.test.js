import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { digest } from "../src/auth.js";
import { zip, crc32 } from "../src/epub.js";
test("ZIP checksums", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  assert.equal(
    zip([["mimetype", "application/epub+zip"]]).readUInt32LE(0),
    0x04034b50,
  );
});
test("API integration in isolated schema", async () => {
  const schema = `library_test_${Date.now()}`;
  const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  let server;
  const { pool } = await import("../src/db.js");
  try {
    await admin.query(`create schema ${schema}`);
    pool.options.options = `-c search_path=${schema},public`;
    await pool.query(await fs.readFile(new URL("../migrations/schema.sql", import.meta.url), "utf8"));
    // Sign-in itself goes through loony-auth; tests create the user and
    // session the OAuth callback would have created.
    async function signIn(email, name) {
      const { rows } = await pool.query(
        "insert into users(auth_subject,email,name) values($1,$2,$3) returning id",
        [randomBytes(16).toString("hex"), email, name],
      );
      const token = randomBytes(32).toString("hex");
      await pool.query(
        "insert into sessions values($1,$2,now()+interval '1 hour')",
        [digest(token), rows[0].id],
      );
      return `library_session=${token}`;
    }
    const { app } = await import("../src/app.js");
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    async function call(method, url, body, cookie) {
      const res = await fetch(base + "/api" + url, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      return {
        status: res.status,
        data,
        cookie: res.headers.get("set-cookie")?.split(";")[0],
      };
    }
    assert.equal((await call("POST", "/books", { title: "No" })).status, 403);
    assert.deepEqual(await (await fetch(base + "/api/ready")).json(), { ok: true, database: "up" });
    const callback = await fetch(base + "/api/auth/callback?code=x&state=y", {
      redirect: "manual",
    });
    assert.equal(callback.status, 303);
    assert.match(callback.headers.get("location"), /auth_error=invalid_state/);
    const cookie = await signIn("editor@example.com", "Editor");
    assert.equal(
      (await call("GET", "/auth/me", undefined, cookie)).data.user.role,
      "reader",
    );
    assert.equal(
      (await call("POST", "/books", { title: "No" }, cookie)).status,
      403,
    );
    await pool.query(
      "update users set role='editor' where email='editor@example.com'",
    );
    const book = await call(
      "POST",
      "/books",
      { title: "Test Book", author: "Author" },
      cookie,
    );
    assert.equal(book.status, 201);
    const slug = book.data.book.slug,
      bid = book.data.book.id;
    assert.equal((await call("GET", "/books")).data.books.length, 0);
    assert.equal((await call("GET", `/books/${slug}`)).status, 404);
    const chapter = await call(
      "POST",
      `/books/${slug}/chapters`,
      { title: "Chapter" },
      cookie,
    );
    assert.equal(chapter.status, 201);
    const sid = chapter.data.section.id;
    // Import health: the last import's issues, linked to their section.
    await pool.query("update sections set source_file = '02_Chapter/p_page_0001.md' where id = $1", [sid]);
    await pool.query(
      `insert into import_reports (book_id, mode, stats, diagnostics, missing_images)
       values ($1, 'load', '{"chapters": 1}', $2, $3)`,
      [
        bid,
        JSON.stringify([{ severity: "warning", code: "folders.loose_file", message: "stray", file: "02_Chapter/p_page_0002.md", line: 3 }]),
        JSON.stringify([{ src: "fig.png", file: "02_Chapter/p_page_0001.md", line: 7 }]),
      ],
    );
    // Not for anonymous visitors (a draft book is hidden from them: 404).
    assert.ok([403, 404].includes((await call("GET", `/books/${slug}/import-report`)).status));
    const health = (await call("GET", `/books/${slug}/import-report`, undefined, cookie)).data;
    assert.equal(health.report.stats.chapters, 1);
    assert.equal(health.issues[0].section.id, sid, "a page in the section's folder belongs to it");
    assert.equal(health.missingImages[0].section.id, sid);
    assert.ok(health.emptySections.some((e) => e.id === sid), "a section with no blocks yet is listed");
    assert.equal(
      (
        await call(
          "PUT",
          `/sections/${sid}/draft`,
          { markdown: "Unique search content" },
          cookie,
        )
      ).status,
      200,
    );
    assert.equal((await call("GET", `/sections/${sid}`)).status, 404);
    // Work in progress: an unpublished book, with the section just saved as
    // the place to carry on from. Not for anonymous visitors.
    assert.ok([401, 403].includes((await call("GET", "/drafts")).status));
    let [draftBook] = (await call("GET", "/drafts", undefined, cookie)).data.books;
    assert.deepEqual(
      [draftBook.slug, draftBook.status, draftBook.changed_count, draftBook.last_edit.id, draftBook.last_edit.mine],
      [slug, "draft", 1, sid, true],
    );
    assert.deepEqual(draftBook.sections.map((x) => [x.id, x.changed, x.published]), [[sid, true, false]]);
    await call(
      "PATCH",
      `/books/${slug}`,
      {
        title: "Test Book",
        author_names: ["One", "Two"],
        genres: ["Rust"],
        language: "en",
        status: "published",
      },
      cookie,
    );
    assert.equal(
      (await call("GET", `/books/${slug}/toc`)).data.chapters.length,
      0,
    );
    assert.equal(
      (await call("GET", "/search?q=Unique")).data.results.length,
      0,
    );
    assert.equal(
      (await call("POST", `/sections/${sid}/publish`, {}, cookie)).status,
      200,
    );
    assert.equal(
      (await call("GET", `/sections/${sid}`)).data.blocks[0].content.text,
      "Unique search content",
    );
    // Both searches point at the matching block and the words to highlight.
    const [hit] = (await call("GET", "/search?q=Unique")).data.results;
    const blockId = (await call("GET", `/sections/${sid}`)).data.blocks[0].id;
    assert.deepEqual([hit.block_id, hit.terms], [blockId, ["unique"]]);
    const [bookHit] = (await call("GET", `/books/${slug}/search?q=searching`)).data.results;
    assert.deepEqual([bookHit.block_id, bookHit.terms], [blockId, ["search"]]);
    assert.equal(
      (await call("GET", "/discover")).data.books[0].authors.length,
      2,
    );
    await call(
      "PUT",
      `/sections/${sid}/draft`,
      { markdown: "Changed draft" },
      cookie,
    );
    assert.equal(
      (await call("GET", `/sections/${sid}`)).data.blocks[0].content.text,
      "Unique search content",
    );
    assert.equal(
      (await call("GET", `/sections/${sid}`)).data.section.draft_markdown,
      undefined,
    );
    // Autosave: each save names the entry it wrote; an autosave naming the
    // previous one updates it instead of adding to the history, but only
    // while it is still the latest entry.
    const historyLength = async () =>
      (await call("GET", `/sections/${sid}/revisions`, undefined, cookie)).data.revisions.length;
    const save = async (markdown, replace_revision) =>
      (await call("PUT", `/sections/${sid}/draft`, { markdown, replace_revision }, cookie)).data.revision_id;
    const before = await historyLength();
    const auto = await save("Changed draft, typing");
    assert.equal(await save("Changed draft, typing more", auto), auto);
    assert.equal(await historyLength(), before + 1);
    const editorView = (await call("GET", `/sections/${sid}/editor`, undefined, cookie)).data;
    assert.equal(editorView.draft_markdown, "Changed draft, typing more");
    const manual = await save("Changed draft");
    assert.notEqual(manual, auto);
    assert.notEqual(await save("Changed draft", auto), auto, "no longer the latest entry");
    assert.ok(await save("Changed draft", "not-a-uuid"));
    assert.equal(await historyLength(), before + 4);
    // A published book with an unpublished change is still in progress.
    [draftBook] = (await call("GET", "/drafts", undefined, cookie)).data.books;
    assert.deepEqual(
      [draftBook.status, draftBook.changed_count, draftBook.unpublished_count],
      ["published", 1, 0],
    );
    assert.deepEqual(draftBook.sections.map((x) => [x.id, x.published]), [[sid, true]]);
    // Saved markdown goes through the book-import parser: fence meta and the
    // normalized language survive, and breaks/footnotes are stored as their
    // own block types instead of being dropped.
    const rich = await call(
      "POST",
      `/books/${slug}/chapters`,
      { title: "Rich" },
      cookie,
    );
    const rid = rich.data.section.id;
    await call(
      "PUT",
      `/sections/${rid}/draft`,
      {
        markdown:
          '```js title="a.js"\nconst a = 1;\n```\n\n---\n\nNote[^1] मोजांनि.\n\n[^1]: Footnote.\n\n## *Formatted* heading',
      },
      cookie,
    );
    assert.equal(
      (await call("POST", `/sections/${rid}/publish`, {}, cookie)).status,
      200,
    );
    // Published sections drop off the list; the edited one stays.
    assert.deepEqual(
      (await call("GET", "/drafts", undefined, cookie)).data.books[0].sections.map((x) => x.id),
      [sid],
    );
    const richBlocks = (await call("GET", `/sections/${rid}`)).data.blocks;
    assert.deepEqual(
      richBlocks.map((b) => b.block_type),
      ["code", "thematic_break", "paragraph", "footnote", "subheading"],
    );
    // A heading keeps its inline formatting for the reader and the editor.
    assert.deepEqual(richBlocks[4].content, {
      text: "Formatted heading",
      markdown: "*Formatted* heading",
    });
    assert.deepEqual(
      [
        richBlocks[0].content.lang,
        richBlocks[0].content.meta,
        richBlocks[0].content.language,
      ],
      ["js", 'title="a.js"', "javascript"],
    );
    // In-book search: Devanagari words match as prefixes (Bodo suffixes),
    // and the code / prose and chapter filters narrow the results.
    const inBook = async (query) =>
      (await call("GET", `/books/${slug}/search?${query}`)).data.results.map((r) => r.title);
    assert.deepEqual(await inBook("q=" + encodeURIComponent("मोजां")), ["Rich"]);
    assert.deepEqual(await inBook("q=const&kind=code"), ["Rich"]);
    assert.deepEqual(await inBook("q=const&kind=prose"), []);
    assert.deepEqual(await inBook("q=const&chapter=rich"), ["Rich"]);
    assert.deepEqual(await inBook("q=const&chapter=no-such-chapter"), []);
    // A section whose title matches is found by its title alone, but a
    // search of only stop words matches no titles.
    assert.ok((await inBook("q=Rich")).includes("Rich"));
    assert.deepEqual(await inBook("q=the"), []);
    const rc = await signIn("reader@example.com", "Reader");
    assert.equal(
      (await call("POST", `/sections/${sid}/publish`, {}, rc)).status,
      403,
    );
    assert.equal(
      (await call("PUT", "/me/progress", { section_id: sid }, rc)).status,
      200,
    );
    assert.equal(
      (
        await call(
          "PUT",
          `/me/shelves/${bid}`,
          { favorite: true, wishlist: true, rating: 5, review: "Good" },
          rc,
        )
      ).status,
      200,
    );
    const annotation = await call(
      "POST",
      "/me/annotations",
      { section_id: sid, kind: "note", note: "Private" },
      rc,
    );
    assert.equal(annotation.status, 201);
    assert.equal(
      (await call("GET", "/me", undefined, cookie)).data.annotations.length,
      0,
    );
    await call(
      "DELETE",
      `/me/annotations/${annotation.data.id}`,
      undefined,
      cookie,
    );
    assert.equal(
      (await call("GET", "/me", undefined, rc)).data.annotations.length,
      1,
    );
    assert.equal(
      (await call("GET", "/me", undefined, rc)).data.reading[0].section_id,
      sid,
    );
    assert.equal(
      (await call("GET", `/books/${slug}/export?format=md`)).status,
      200,
    );
    assert.equal(
      (await call("GET", `/books/${slug}/export?format=epub`)).status,
      200,
    );
    const second = await call(
      "POST",
      `/books/${slug}/chapters`,
      { title: "Second" },
      cookie,
    );
    assert.equal(
      (
        await call(
          "PUT",
          "/reorder",
          {
            kind: "chapters",
            ids: [
              second.data.chapter.id,
              chapter.data.chapter.id,
              rich.data.chapter.id,
            ],
          },
          cookie,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await call(
          "POST",
          "/sections",
          {
            chapter_id: second.data.chapter.id,
            parent_id: sid,
            title: "Invalid",
          },
          cookie,
        )
      ).status,
      404,
    );
    const history = await call(
      "GET",
      `/sections/${sid}/revisions`,
      undefined,
      cookie,
    );
    assert(history.data.revisions.length > 0);
    assert.equal(
      (
        await call(
          "POST",
          `/sections/${sid}/restore/${history.data.revisions[0].id}`,
          {},
          cookie,
        )
      ).status,
      200,
    );
    const blockedOrigin = await fetch(
      base + "/api/sections/" + sid + "/publish",
      {
        method: "POST",
        headers: {
          Origin: "https://untrusted.example",
          Cookie: cookie,
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );
    assert.equal(blockedOrigin.status, 403);
    const child = await call(
      "POST",
      "/sections",
      { chapter_id: chapter.data.chapter.id, parent_id: sid, title: "Nested" },
      cookie,
    );
    await call(
      "PUT",
      `/sections/${child.data.section.id}/draft`,
      { markdown: "Hidden nested marker" },
      cookie,
    );
    await call(
      "POST",
      `/sections/${child.data.section.id}/publish`,
      {},
      cookie,
    );
    await pool.query("update sections set status='draft' where id=$1", [sid]);
    assert.equal(
      (await call("GET", `/sections/${child.data.section.id}`)).status,
      404,
    );
    assert.equal(
      (await call("GET", `/books/${slug}/search?q=Hidden`)).data.results.length,
      0,
    );
    assert.equal(
      (await call("GET", "/search?q=Hidden")).data.results.length,
      0,
    );
    assert.equal(
      (await call("GET", "/me", undefined, rc)).data.reading.length,
      0,
    );
    assert.equal(
      (await call("GET", "/me", undefined, rc)).data.annotations.length,
      0,
    );
    const emptyExport = await call("GET", `/books/${slug}/export?format=md`);
    assert(!emptyExport.data.includes("Hidden nested marker"));
    // Editing workflow: bulk publish, split, merge, discard, activity.
    const splitting = await call("POST", `/books/${slug}/chapters`, { title: "Splitting" }, cookie);
    const xs = splitting.data.section.id;
    await call(
      "PUT",
      `/sections/${xs}/draft`,
      { markdown: "Intro.\n\n## Part two\n\nMore.\n\n## Part three\n\nLast." },
      cookie,
    );
    assert.equal(
      (await call("POST", `/sections/${xs}/split`, { block_id: xs }, cookie)).status,
      409,
      "not while a draft is pending",
    );
    assert.equal((await call("POST", "/sections/publish", { ids: [] }, cookie)).status, 400);
    assert.equal((await call("POST", "/sections/publish", { ids: [xs] }, rc)).status, 403);
    assert.equal((await call("POST", "/sections/publish", { ids: [xs, xs] }, cookie)).data.published, 1);
    const blocksOf = async (id) => (await call("GET", `/sections/${id}`, undefined, cookie)).data.blocks;
    const texts = (blocks) => blocks.map((b) => `${b.block_type}:${b.content.text}`);
    const [intro, partTwo] = await blocksOf(xs);
    assert.equal(
      (await call("POST", `/sections/${xs}/split`, { block_id: intro.id }, cookie)).status,
      400,
      "a paragraph is no place to split",
    );
    const parted = await call("POST", `/sections/${xs}/split`, { block_id: partTwo.id }, cookie);
    assert.equal(parted.status, 201);
    const ps = parted.data.section.id;
    assert.equal(parted.data.section.title, "Part two");
    assert.deepEqual(texts(await blocksOf(xs)), ["paragraph:Intro."]);
    assert.deepEqual(texts(await blocksOf(ps)), ["paragraph:More.", "subheading:Part three", "paragraph:Last."]);
    const splitToc = (await call("GET", `/books/${slug}/toc`, undefined, cookie)).data.chapters.find(
      (c) => c.id === splitting.data.chapter.id,
    );
    assert.deepEqual(splitToc.sections.map((x) => x.id), [xs, ps]);
    assert.equal((await call("POST", `/sections/${xs}/merge`, {}, cookie)).status, 400, "nothing before it");
    assert.equal((await call("POST", `/sections/${ps}/merge`, {}, cookie)).data.section.id, xs);
    assert.deepEqual(texts(await blocksOf(xs)), [
      "paragraph:Intro.",
      "subheading:Part two",
      "paragraph:More.",
      "subheading:Part three",
      "paragraph:Last.",
    ]);
    assert.equal((await call("GET", `/sections/${ps}`, undefined, cookie)).status, 404);
    // Discarding a draft keeps the published text.
    await call("PUT", `/sections/${xs}/draft`, { markdown: "Throwaway" }, cookie);
    assert.equal((await call("DELETE", `/sections/${xs}/draft`, undefined, cookie)).status, 200);
    assert.equal((await call("GET", `/sections/${xs}/editor`, undefined, cookie)).data.draft_markdown, null);
    assert.equal((await blocksOf(xs)).length, 5);
    // The history says what each entry was and who made it.
    const kinds = (await call("GET", `/sections/${xs}/revisions`, undefined, cookie)).data.revisions;
    assert.deepEqual([kinds[0].kind, kinds[0].user_name], ["saved", "Editor"]);
    assert.ok(kinds.some((k) => k.kind === "published"));
    const [latest] = (await call("GET", "/activity?limit=5", undefined, cookie)).data.activity;
    assert.deepEqual([latest.section_id, latest.kind, latest.mine, latest.book_slug], [xs, "saved", true, slug]);
    assert.equal((await call("GET", "/activity", undefined, rc)).status, 403);
    await call("POST", "/auth/logout", {}, rc);
    assert.equal((await call("GET", "/me", undefined, rc)).status, 401);

    // Word lookup: every glossary at once, the word itself first, then a
    // meaning that has it as a word, then words that start with it.
    const {
      rows: [{ id: lookupBook }],
    } = await pool.query("select id from books where slug = $1", [slug]);
    await pool.query(
      `insert into glossary_terms (book_id, term, expansion) values
         ($1, 'forestry', 'हाग्रामा दानाय'), ($1, 'अरन्य', 'Noun. forest.'), ($1, 'forest', 'हाग्रा'),
         ($1, 'deforestation', 'हाग्रा दानसांनाय'), ($1, '100%', 'all'), ($1, 'थै-बिगियान', 'haematology')`,
      [lookupBook],
    );
    const forest = (await call("GET", "/lookup?q=Forest")).data.results.map((r) => r.term);
    assert.deepEqual(forest, ["forest", "अरन्य", "forestry", "deforestation"]);
    assert.deepEqual((await call("GET", `/lookup?q=${encodeURIComponent("बिगियान")}`)).data.results.map((r) => r.term), ["थै-बिगियान"]);
    // % and _ are letters here, not wildcards.
    assert.deepEqual((await call("GET", "/lookup?q=0%25")).data.results.map((r) => r.term), ["100%"]);
    assert.deepEqual((await call("GET", "/lookup?q=_")).data.results, []);
    assert.equal((await call("GET", "/lookup?q=a&limit=2")).data.results.length, 2);
    assert.deepEqual((await call("GET", "/lookup")).data.sources.map((x) => [x.slug, x.terms]), [[slug, 6]]);
    assert.equal((await call("GET", `/books/${slug}/toc`)).data.glossary_count, 6);
    // A book's glossary comes a page at a time, filtered on the server: the
    // term itself first, then terms starting with the filter.
    const g1 = (await call("GET", `/books/${slug}/glossary?limit=2`)).data;
    assert.deepEqual([g1.total, g1.matched, g1.terms.length], [6, 6, 2]);
    const g2 = (await call("GET", `/books/${slug}/glossary?limit=2&offset=2`)).data;
    assert.equal(new Set([...g1.terms, ...g2.terms].map((t) => t.term)).size, 4, "pages don't overlap");
    const gf = (await call("GET", `/books/${slug}/glossary?q=FOREST`)).data;
    assert.deepEqual([gf.matched, gf.terms.map((t) => t.term)], [4, ["forest", "forestry", "deforestation", "अरन्य"]]);
    assert.equal((await call("GET", `/books/${slug}/glossary?q=${encodeURIComponent("%")}`)).data.terms[0].term, "100%");

    // Covers: a designed cover is saved with its design, under a name that
    // changes with its bytes. Into a throwaway disk store, never the real one.
    const coverDir = await fs.mkdtemp(path.join(os.tmpdir(), "covers-test-"));
    const { DiskStore, setImageStore } = await import("../src/imageStore.js");
    setImageStore(new DiskStore(coverDir));
    try {
      const empty = (await call("GET", `/books/${slug}/cover-design`)).data;
      assert.deepEqual([empty.book.slug, empty.design], [slug, null]);
      const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
      const upload = async (bytes, design, who = cookie) => {
        const form = new FormData();
        if (design !== undefined) form.append("design", design);
        form.append("cover", new Blob([bytes]), "cover.png");
        const res = await fetch(`${base}/api/books/${slug}/cover`, { method: "PUT", body: form, headers: who ? { Cookie: who } : {} });
        return { status: res.status, data: await res.json() };
      };
      const saved = await upload(png, JSON.stringify({ title: "Mine", preset: "modern" }));
      assert.equal(saved.status, 200);
      assert.match(saved.data.cover_image, new RegExp(`^${slug}-[0-9a-f]{10}\\.png$`));
      assert.deepEqual(await fs.readFile(path.join(coverDir, "covers", saved.data.cover_image)), png);
      assert.equal((await call("GET", `/books/${slug}`)).data.cover_image, saved.data.cover_image);
      const again = (await call("GET", `/books/${slug}/cover-design`)).data;
      assert.deepEqual([again.design.title, again.book.cover_image], ["Mine", saved.data.cover_image]);
      // A different image gets a different name, so a cached cover isn't shown.
      assert.notEqual((await upload(Buffer.concat([png, Buffer.from([4])]), "{}")).data.cover_image, saved.data.cover_image);
      assert.equal((await upload(Buffer.from("not an image"), "{}")).status, 400);
      assert.equal((await upload(png, "[1]")).status, 400);
      assert.equal((await upload(png, undefined)).status, 400);
      assert.equal((await upload(png, "{}", null)).status, 403);
    } finally {
      await fs.rm(coverDir, { recursive: true, force: true });
    }
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.end();
    await admin.query(`drop schema if exists ${schema} cascade`);
    await admin.end();
  }
});
