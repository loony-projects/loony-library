import { useEffect, useRef, useState } from "react";
import { useOutletContext, useParams, useSearchParams } from "react-router-dom";
import DOMPurify from "dompurify";
import { Loader2, Search } from "lucide-react";
import { api } from "../api";
import ReadingSkeleton from "./common/ReadingSkeleton";
import { EmptyState, ErrorState } from "./common/States";
import { Button } from "@/components/ui/button";

// A dictionary can have 10,000 terms: they come from the server a page at a
// time, filtered there.
const PAGE = 100;

export default function GlossaryPage() {
  const { bookSlug } = useParams();
  const { book } = useOutletContext() ?? {};
  const label = /glossary|dictionar/.test(book?.category_slug ?? "") ? "All terms" : "Abbreviations";
  const [params, setParams] = useSearchParams();
  // From Word lookup: the page opens filtered to the word.
  const [filter, setFilter] = useState(() => params.get("q") ?? "");
  const [query, setQuery] = useState(filter.trim());
  const [page, setPage] = useState(null); // { q, terms, total, matched }
  const [error, setError] = useState(null);
  const [more, setMore] = useState(false);
  const latest = useRef(0);

  // The filter is asked for once typing pauses, and kept in the address.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(filter.trim());
      setParams(filter.trim() ? { q: filter.trim() } : {}, { replace: true });
    }, 250);
    return () => clearTimeout(t);
  }, [filter, setParams]);

  // The first page for this book and filter; only the newest answer counts.
  useEffect(() => {
    const request = ++latest.current;
    api
      .glossary(bookSlug, { q: query, limit: PAGE })
      .then((d) => {
        if (request !== latest.current) return;
        setError(null);
        setPage({ q: query, ...d });
      })
      .catch((e) => request === latest.current && setError(e.message));
  }, [bookSlug, query]);

  async function showMore() {
    const request = latest.current;
    setMore(true);
    try {
      const d = await api.glossary(bookSlug, { q: page.q, offset: page.terms.length, limit: PAGE });
      if (request === latest.current) setPage((p) => ({ ...p, terms: [...p.terms, ...d.terms], matched: d.matched }));
    } catch (e) {
      setError(e.message);
    } finally {
      setMore(false);
    }
  }

  if (error && !page) return <ErrorState title={`Couldn’t load ${label.toLowerCase()}`} message={error} />;
  if (!page) return <ReadingSkeleton />;
  const { terms, total, matched } = page;
  const left = matched - terms.length;

  return (
    <article className="animate-in fade-in-0 duration-300">
      <header className="mb-8 border-b pb-6">
        <p className="mb-3 text-[13px] font-semibold tracking-wide text-primary">Reference</p>
        <h1 className="font-serif text-[2.75rem] font-medium leading-tight tracking-[-0.015em]">
          {label}
        </h1>
        {(total > 8 || filter) && (
          <div className="relative mt-6 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label={`Filter ${label.toLowerCase()}`}
              placeholder={`Filter ${total.toLocaleString()} terms…`}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm shadow-xs outline-none focus:border-primary/50 focus:ring-[3px] focus:ring-ring"
            />
          </div>
        )}
        {page.q && matched > 0 && (
          <p className="mt-3 text-[13px] text-muted-foreground" aria-live="polite">
            {matched.toLocaleString()} of {total.toLocaleString()} terms match.
          </p>
        )}
      </header>
      {terms.length === 0 ? (
        <EmptyState title="No terms" description={total ? "Nothing matches that filter." : `This book has no ${label.toLowerCase()}.`} />
      ) : (
        <dl className="divide-y">
          {terms.map((t, i) => (
            <div key={i} className="grid gap-1 py-3.5 sm:grid-cols-[10rem_1fr] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold text-primary">{t.term}</dt>
              <dd
                className="font-serif text-[17px] leading-relaxed"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(t.expansion) }}
              />
            </div>
          ))}
        </dl>
      )}
      {left > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button variant="outline" onClick={showMore} disabled={more}>
            {more && <Loader2 className="animate-spin" />}
            Show {Math.min(PAGE, left)} more
          </Button>
          <span className="text-sm text-muted-foreground">
            {terms.length.toLocaleString()} of {matched.toLocaleString()} shown
          </span>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
    </article>
  );
}
