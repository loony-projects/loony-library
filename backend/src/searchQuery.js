// The tsquery for a reader's search text, as SQL around the parameter that
// holds it (e.g. searchQuerySQL("$1")).
//
// websearch syntax ("quoted phrases", or, -excluded words) with English
// stemming, plus prefix matching for Devanagari words of three or more
// letters: Bodo and Hindi add suffixes the English configuration doesn't
// strip, so "मोजां" should also find "मोजांनि" and "मोजांयै". The edited
// query text is cast straight back to tsquery, which keeps the lexemes and
// the query's structure exactly as websearch_to_tsquery made them (parsing
// it again would split compounds like 'reader-writ' and change phrases).
const DEVANAGARI = "ऀ-ॿ";

export const searchQuerySQL = (param) =>
  `(regexp_replace(websearch_to_tsquery('english', ${param})::text, ` +
  `'''((?=[^'']*[${DEVANAGARI}])[^'']{3,})''', '''\\1'':*', 'g'))::tsquery`;

// Whether a section title matches: its words match the query, or it
// contains the search text as typed ("Atom" in "Atomics"). Only when the
// query has real words - a search for "the" shouldn't match every title.
export const titleMatchSQL = (title, query, param) =>
  `(numnode(${query}) > 0 and (to_tsvector('english', ${title}) @@ ${query} or ${title} ilike '%' || ${param} || '%'))`;
