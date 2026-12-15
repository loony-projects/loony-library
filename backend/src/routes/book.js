import { createHash } from "node:crypto";
import { publishedSQL } from "../features.js";
import { imageType } from "../imageType.js";
import { imageStore } from "../imageStore.js";
import { Router } from "express";
import multer from "multer";
import { pool, resolveBookId } from "../db.js";
import { slugify } from "../slugify.js";

// Kept in memory rather than written straight to disk: the cover's final
// filename is derived from the book's (uniquified) slug, which isn't known
// until the route handler runs - multer's own storage callbacks fire before
// that, while the multipart stream is still being parsed.
const uploadCover = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/"))
      return cb(new Error("Cover must be an image"));
    cb(null, true);
  },
});

export const router = Router();

router.get("/books", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select b.id, b.slug, b.title, b.author, b.published_year, b.cover_image, b.created_at, b.language, b.series, b.volume, b.status,
              cat.id as category_id, cat.slug as category_slug, cat.name as category_name,
              parent_cat.id as category_parent_id, parent_cat.slug as category_parent_slug, parent_cat.name as category_parent_name,
              count(c.id) filter (where c.number is not null)::int as chapter_count
       from books b
       left join chapters c on c.book_id = b.id
       left join categories cat on cat.id = b.category_id
       left join categories parent_cat on parent_cat.id = cat.parent_id
       where b.status = 'published' or $1::boolean
       group by b.id, cat.id, parent_cat.id
       order by b.title`,
      [req.user?.role === "editor"],
    );
    res.json({ books: rows });
  } catch (err) {
    next(err);
  }
});

// Creates a new book, optionally with cover art and/or an opening batch of
// chapters (see POST /books/:slug/chapters below, called separately by the
// frontend's creation wizard for each one) - a book with zero chapters is
// still a valid, navigable (if empty) state, same as one whose last chapter
// was just deleted. multipart/form-data rather than JSON, since a cover
// image may be attached. The slug is derived from the title and uniquified
// automatically (title-2, title-3, ...) rather than asked for, matching how
// chapter/section titles don't require the user to think about slugs either.
router.post("/books", uploadCover.single("cover"), async (req, res, next) => {
  const { title, author, publisher, isbn, edition, price } = req.body;
  if (!title || typeof title !== "string") {
    return res.status(400).json({ error: "title (string) is required" });
  }

  let publishedYear = null;
  if (req.body.published_year) {
    publishedYear = parseInt(req.body.published_year, 10);
    if (Number.isNaN(publishedYear)) {
      return res.status(400).json({ error: "published_year must be a number" });
    }
  }

  let categoryId = null;
  if (req.body.category_id) {
    const { rows } = await pool.query("select id from categories where id = $1", [req.body.category_id]);
    if (!rows.length) return res.status(400).json({ error: "Unknown category" });
    categoryId = req.body.category_id;
  }

  const client = await pool.connect();
  try {
    await client.query("begin");

    const baseSlug = slugify(title);
    const { rows: clashes } = await client.query(
      "select slug from books where slug = $1 or slug like $2",
      [baseSlug, `${baseSlug}-%`],
    );
    const taken = new Set(clashes.map((r) => r.slug));
    let slug = baseSlug;
    for (let i = 2; taken.has(slug); i++) slug = `${baseSlug}-${i}`;

    let coverImage = null;
    if (req.file) {
      const ext = imageType(req.file.buffer);
      if (!ext) {
        await client.query("rollback");
        return res
          .status(400)
          .json({ error: "Cover must be a PNG, JPEG or WebP image" });
      }
      coverImage = `${slug}.${ext}`;
      await imageStore().put("covers", coverImage, req.file.buffer);
    }

    const {
      rows: [book],
    } = await client.query(
      `insert into books (slug, title, author, publisher, isbn, edition, price, published_year, cover_image, category_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
      [
        slug,
        title,
        author || null,
        publisher || null,
        isbn || null,
        edition || null,
        price || null,
        publishedYear,
        coverImage,
        categoryId,
      ],
    );

    if (author?.trim()) {
      const {
        rows: [entity],
      } = await client.query(
        "insert into authors(name) values($1) on conflict(name) do update set name=excluded.name returning id",
        [author.trim()],
      );
      await client.query("insert into book_authors values($1,$2)", [
        book.id,
        entity.id,
      ]);
    }
    await client.query("commit");
    res.status(201).json({ book });
  } catch (err) {
    await client.query("rollback");
    next(err);
  } finally {
    client.release();
  }
});

router.get("/books/:slug", resolveBookId, async (req, res, next) => {
  try {
    const { rows } = await pool.query("select * from books where id = $1", [
      req.bookId,
    ]);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.get("/books/:slug/toc", resolveBookId, async (req, res, next) => {
  try {
    const { rows: chapters } = await pool.query(
      `select c.id, c.number, c.slug, c.title, c.sort_order, c.role
       from chapters c where c.book_id = $1 and ($2 or exists (select 1 from sections s join books b on b.id=c.book_id where s.chapter_id=c.id and ${publishedSQL})) order by c.sort_order`,
      [req.bookId, req.user?.role === "editor"],
    );

    const { rows: sections } = await pool.query(
      `select s.id, s.chapter_id, s.parent_id, s.numbering, s.title, s.depth, s.sort_order
       from sections s
       join chapters c on c.id = s.chapter_id
       join books b on b.id=c.book_id
       where c.book_id = $1 and (${publishedSQL} or $2)
       order by s.sort_order`,
      [req.bookId, req.user?.role === "editor"],
    );

    const byId = new Map();
    for (const s of sections) byId.set(s.id, { ...s, children: [] });

    const byChapter = new Map(
      chapters.map((c) => [c.id, { ...c, sections: [] }]),
    );
    for (const s of sections) {
      const node = byId.get(s.id);
      if (s.parent_id && byId.has(s.parent_id)) {
        byId.get(s.parent_id).children.push(node);
      } else {
        byChapter.get(s.chapter_id)?.sections.push(node);
      }
    }

    // How many glossary terms the book has: the sidebar links to them only
    // when there are some.
    const {
      rows: [{ n }],
    } = await pool.query("select count(*)::int n from glossary_terms where book_id = $1", [req.bookId]);
    res.json({ chapters: [...byChapter.values()], glossary_count: n });
  } catch (err) {
    next(err);
  }
});

// The cover designer's starting point: the design saved with the current
// cover (by `./loony covers` or an earlier save), or null, plus the book's
// record for drawing a fresh automatic one (frontend/src/lib/coverDesign.js).
router.get("/books/:slug/cover-design", resolveBookId, async (req, res, next) => {
  try {
    const {
      rows: [book],
    } = await pool.query(
      `select b.slug, b.title, b.author, b.publisher, b.edition, b.published_year, b.series, b.volume, b.language, b.cover_image,
              c.slug as category_slug, c.name as category_name
         from books b left join categories c on c.id = b.category_id where b.id = $1`,
      [req.bookId],
    );
    let design = null;
    const saved = await imageStore().get("covers", `${book.slug}.design.json`);
    if (saved) {
      try {
        design = JSON.parse(saved.toString("utf8"));
      } catch {
        /* unreadable: the designer starts afresh */
      }
    }
    res.json({ book, design });
  } catch (err) {
    next(err);
  }
});

// Saves a designed cover (editors only, like every write): the image the
// designer drew, stored under a name that changes with its bytes (covers are
// cached for a day), and the design beside it so it can be opened again.
const uploadDesignedCover = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, fieldSize: 4 * 1024 * 1024, files: 1 },
});
router.put("/books/:slug/cover", resolveBookId, uploadDesignedCover.single("cover"), async (req, res, next) => {
  try {
    const ext = req.file && imageType(req.file.buffer);
    if (!ext) return res.status(400).json({ error: "cover must be a PNG, JPEG or WebP image" });
    let design = null;
    try {
      design = JSON.parse(req.body.design ?? "null");
    } catch {
      /* checked below */
    }
    if (!design || typeof design !== "object" || Array.isArray(design))
      return res.status(400).json({ error: "design must be a JSON object" });

    const {
      rows: [{ slug }],
    } = await pool.query("select slug from books where id = $1", [req.bookId]);
    const name = `${slug}-${createHash("sha1").update(req.file.buffer).digest("hex").slice(0, 10)}.${ext}`;
    await imageStore().put("covers", name, req.file.buffer);
    await imageStore().put("covers", `${slug}.design.json`, Buffer.from(JSON.stringify(design)));
    await pool.query("update books set cover_image = $2 where id = $1", [req.bookId, name]);
    res.json({ cover_image: name });
  } catch (err) {
    next(err);
  }
});

// Creates a new chapter, appended after the book's existing chapters, along
// with one empty top-level section titled after the chapter - every chapter
// needs at least one section to be navigable/editable, mirroring how the
// migration tool always gives a chapter its first section up front.
router.post("/books/:slug/chapters", resolveBookId, async (req, res, next) => {
  const { title, number } = req.body;
  if (!title || typeof title !== "string") {
    return res.status(400).json({ error: "title (string) is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("begin");

    const {
      rows: [{ next_order }],
    } = await client.query(
      "select coalesce(max(sort_order), -1) + 1 as next_order from chapters where book_id = $1",
      [req.bookId],
    );

    const {
      rows: [chapter],
    } = await client.query(
      `insert into chapters (book_id, number, slug, title, sort_order)
       values ($1,$2,$3,$4,$5) returning *`,
      [req.bookId, number || null, slugify(title), title, next_order],
    );

    const {
      rows: [section],
    } = await client.query(
      `insert into sections (chapter_id, parent_id, numbering, title, depth, sort_order)
       values ($1, null, null, $2, 1, 0) returning *`,
      [chapter.id, title],
    );

    await client.query("commit");
    res.status(201).json({ chapter, section });
  } catch (err) {
    await client.query("rollback");
    next(err);
  } finally {
    client.release();
  }
});

// Deletes a chapter and everything in it - cascades to its sections
// (recursively, through their own parent_id self-reference), content_blocks,
// figures, and tables via the schema's ON DELETE CASCADE chain.
router.delete("/chapters/:id", async (req, res, next) => {
  try {
    const { rowCount } = await pool.query(
      "delete from chapters where id = $1",
      [req.params.id],
    );
    if (!rowCount) return res.status(404).json({ error: "Chapter not found" });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
