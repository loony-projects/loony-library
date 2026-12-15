import { publishedSQL } from "../features.js";
import { Router } from "express";
import { pool, resolveBookId } from "../db.js";
import { HEADLINE_OPTIONS, markedSnippet, matchedTerms } from "../searchSnippet.js";
import { searchQuerySQL, titleMatchSQL } from "../searchQuery.js";

export const router = Router();

// Search inside one book: ranked full-text matches, one per section (its
// best-matching block), plus sections whose title contains the words - a
// title match ranks higher. websearch syntax: "quoted phrases", or,
// -excluded words (see searchQuery.js). block_id and terms (the matched
// words) let the reader jump to that block and highlight them.
// Filters: chapter=<chapter slug>, kind=code|prose (only code blocks, or
// everything else; title matches don't count then).
router.get("/books/:slug/search", resolveBookId, async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 200);
    if (!q) return res.json({ results: [] });
    const chapter = req.query.chapter ? String(req.query.chapter) : null;
    const kind = ["code", "prose"].includes(req.query.kind) ? req.query.kind : null;

    const { rows } = await pool.query(
      `with query as (select ${searchQuerySQL("$1")} q),
       visible as (
         select s.id, s.numbering, s.title, s.role, c.slug as chapter_slug, c.title as chapter_title
         from sections s
         join chapters c on c.id = s.chapter_id
         join books b on b.id = c.book_id
         where c.book_id = $2 and (${publishedSQL} or $3) and ($5::text is null or c.slug = $5)
       ),
       text_hits as (
         select distinct on (v.id) v.id, cb.id as block_id, cb.content->>'text' as text,
                ts_rank(cb.tsv, query.q) as rank
         from content_blocks cb join visible v on v.id = cb.section_id cross join query
         where cb.tsv @@ query.q
           and ($6::text is null or (cb.block_type = 'code') = ($6 = 'code'))
         order by v.id, rank desc
       ),
       title_hits as (
         select id from visible cross join query
         where $6::text is null and ${titleMatchSQL("visible.title", "query.q", "$1")}
       )
       select v.id as section_id, t.block_id, v.numbering, v.title, v.chapter_slug, v.chapter_title,
              (coalesce(t.rank, 0) + case when th.id is not null then 1 else 0 end)
                -- contents and index pages mention everything: rank them last
                * case when v.role in ('toc', 'index') then 0.1 else 1 end as rank,
              case when t.text is not null then ts_headline('english', t.text, query.q, $4) end as snippet
       from visible v
       left join text_hits t on t.id = v.id
       left join title_hits th on th.id = v.id
       cross join query
       where t.id is not null or th.id is not null
       order by rank desc
       limit 20`,
      [q, req.bookId, req.user?.role === "editor", HEADLINE_OPTIONS, chapter, kind],
    );
    for (const row of rows) {
      row.terms = matchedTerms(row.snippet);
      row.snippet = markedSnippet(row.snippet);
    }

    res.json({ results: rows });
  } catch (err) {
    next(err);
  }
});
