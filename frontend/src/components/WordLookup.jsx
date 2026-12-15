import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Languages, Search } from "lucide-react";
import { api } from "../api";
import Navbar from "./common/Navbar";
import { EmptyState, ErrorState } from "./common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { langAttr } from "@/lib/format";

// One word in, its meanings out of every dictionary and glossary, grouped by
// the book they come from. Used by the lookup page and the reading pages'
// "Look up" for a selected word.
export function LookupResults({ results, query, compact = false }) {
  const groups = [];
  for (const r of results) {
    let g = groups.find((x) => x.slug === r.slug);
    if (!g) groups.push((g = { slug: r.slug, title: r.title, language: r.language, items: [] }));
    g.items.push(r);
  }
  return (
    <div className={compact ? "grid gap-4" : "grid gap-8"}>
      {groups.map((g) => (
        <section key={g.slug} aria-label={g.title}>
          <h2 className={compact ? "mb-1.5 text-[12px] font-medium text-muted-foreground" : "mb-2 text-[13px] font-medium text-muted-foreground"}>
            <Link to={`/${g.slug}/glossary?q=${encodeURIComponent(query)}`} lang={langAttr(g.language)} className="hover:text-primary hover:underline">
              {g.title}
            </Link>
          </h2>
          <dl className={compact ? "grid gap-1.5" : "divide-y rounded-xl border bg-card"}>
            {g.items.map((r, i) => (
              <div key={i} className={compact ? "grid gap-0.5" : "grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-4"}>
                <dt className={compact ? "font-serif text-[15px] font-medium" : "font-serif text-[17px] font-medium"}>{r.term}</dt>
                <dd className={compact ? "text-[13.5px] text-foreground/80" : "text-[15px] text-foreground/85"}>{r.expansion}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

// A word lookup across the whole library: Bodo, English or Hindi.
export default function WordLookup() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const [sources, setSources] = useState(null);
  const [found, setFound] = useState(null); // { q, results }
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .lookup("")
      .then((d) => setSources(d.sources))
      .catch(() => {});
  }, []);

  // The address follows the box (replace: no history entry per keystroke).
  useEffect(() => {
    const t = setTimeout(() => setParams(text.trim() ? { q: text.trim() } : {}, { replace: true }), 200);
    return () => clearTimeout(t);
  }, [text, setParams]);

  useEffect(() => {
    if (!q) return;
    let live = true;
    api
      .lookup(q, 60)
      .then((d) => {
        if (!live) return;
        setError("");
        setFound(d);
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [q]);

  const terms = sources?.reduce((n, s) => n + s.terms, 0);
  let body = null;
  if (!q) body = null;
  else if (error) body = <ErrorState title="The lookup failed" message={error} />;
  else if (!found || found.q !== q.normalize("NFC").toLocaleLowerCase())
    body = (
      <div className="grid gap-3" aria-label="Looking up">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  else if (found.results.length === 0)
    body = <EmptyState icon={Search} title="No match" description={`Nothing in the dictionaries or glossaries for “${q}”. Try fewer letters or another spelling.`} />;
  else body = <LookupResults results={found.results} query={q} />;

  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8 sm:px-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
          <Link to="/">
            <ArrowLeft /> Library
          </Link>
        </Button>
        <header className="mb-6 mt-6">
          <h1 className="font-serif text-4xl font-medium tracking-tight">Word lookup</h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Bodo, English or Hindi — every dictionary and glossary in the library at once.
            {terms > 0 && ` ${terms.toLocaleString()} entries in ${sources.length} books.`}
          </p>
        </header>
        <div className="relative mb-8">
          <Languages aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            type="search"
            aria-label="Word to look up"
            placeholder="A word: forest, बिगियान, अंकुर…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-12 pl-11 text-base"
          />
        </div>
        <div aria-live="polite">{body}</div>
      </main>
    </div>
  );
}
