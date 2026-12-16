import { Router } from "express";
import { pool, resolveBookId } from "../db.js";

export const router = Router();

const regexEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const likeEscape = (s) => s.replace(/[\\%_]/g, "\\$&");

// A book's glossary a page at a time - a dictionary has up to 10,000 terms
// (870 KB at once). q filters on the term and its meaning; the term itself,
// then terms starting with q, come first, then the rest alphabetically.
// Returns the page, the book's total, and how many match q.
router.get("/books/:slug/glossary", resolveBookId, async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").normalize("NFC").trim().toLocaleLowerCase().slice(0, 100);
    const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const offset = Math.max(0, Number.parseInt(req.query.offset, 10) || 0);
    const like = `%${likeEscape(q)}%`;
    const where = "book_id = $1 and ($2 = '' or lower(term) like $3 or lower(expansion) like $3)";
    const [{ rows: terms }, { rows: [counts] }] = await Promise.all([
      pool.query(
        `select term, expansion from glossary_terms where ${where}
          order by lower(term) = $2 desc, lower(term) like $4 || '%' desc, term, id
          limit $5 offset $6`,
        [req.bookId, q, like, likeEscape(q), limit, offset],
      ),
      pool.query(
        `select count(*)::int total, count(*) filter (where $2 = '' or lower(term) like $3 or lower(expansion) like $3)::int matched
           from glossary_terms where book_id = $1`,
        [req.bookId, q, like],
      ),
    ]);
    res.json({ terms, total: counts.total, matched: counts.matched, offset, limit });
  } catch (err) {
    next(err);
  }
});

router.get("/books/:slug/symbols", resolveBookId, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "select symbol, description from symbols where book_id = $1 order by symbol",
      [req.bookId],
    );
    res.json({ symbols: rows });
  } catch (err) {
    next(err);
  }
});

// Separators a meaning's words sit between: spaces and punctuation, the
// Devanagari danda included. (Postgres' word classes split Devanagari
// words at their vowel signs, so word boundaries are spelled out.)
const SEP = String.raw`[[:space:].,;:()\[\]/"'?!।॥–—-]`;

// Word lookup across every dictionary and glossary in the library: Bodo,
// English or Hindi in, whichever way the book goes (English -> Bodo
// glossaries, Bodo -> English and Hindi -> Bodo dictionaries). Without q:
// the books it searches. Ranked: the word itself, then meanings that have it
// as a word (shortest meaning first: "forest" finds अरन्य, "Noun. forest."),
// words starting with it, then any other match.
router.get("/lookup", async (req, res, next) => {
  try {
    const editor = req.user?.role === "editor";
    const q = String(req.query.q ?? "").normalize("NFC").trim().toLocaleLowerCase().slice(0, 100);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 40));
    if (!q) {
      const { rows } = await pool.query(
        `select b.slug, b.title, b.language, count(*)::int terms
           from glossary_terms g join books b on b.id = g.book_id
          where b.status = 'published' or $1
          group by b.id order by count(*) desc`,
        [editor],
      );
      return res.json({ sources: rows });
    }
    const { rows } = await pool.query(
      `select g.term, g.expansion, b.slug, b.title, b.language,
              case when lower(g.term) = $1 then 0
                   when lower(g.expansion) ~ $3 then 1
                   when lower(g.term) like $2 || '%' then 2
                   when lower(g.term) like '%' || $2 || '%' then 3
                   else 4 end as rank
         from glossary_terms g join books b on b.id = g.book_id
        where (b.status = 'published' or $5)
          and (lower(g.term) like '%' || $2 || '%' or lower(g.expansion) like '%' || $2 || '%')
        order by rank, case when lower(g.term) = $1 or lower(g.expansion) !~ $3 then length(g.term) else length(g.expansion) end, g.term
        limit $4`,
      [q, likeEscape(q), `(^|${SEP})${regexEscape(q)}(${SEP}|$)`, limit, editor],
    );
    res.json({ q, results: rows });
  } catch (err) {
    next(err);
  }
});
