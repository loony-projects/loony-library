import { useId, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "../api";

// Search inside the book, as you type. Results are a listbox the arrow keys
// move through (Enter opens one, Escape closes the list); opening a result
// jumps to the matching passage and highlights the words (state.match, see
// SectionPage).
export default function SearchBox({ onNavigate }) {
  const { bookSlug } = useParams();
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef(null);
  // Only the newest request may update the list: a slow answer for "jav"
  // must not replace the one for "java".
  const latest = useRef(0);
  const navigate = useNavigate();
  const listId = useId();
  const optionId = (i) => `${listId}-${i}`;

  function onChange(e) {
    const value = e.target.value;
    setQ(value);
    clearTimeout(timer.current);
    const request = ++latest.current;
    if (!value.trim()) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      try {
        const data = await api.search(bookSlug, value);
        if (request !== latest.current) return;
        setResults(data.results);
        setActive(data.results.length ? 0 : -1);
        setOpen(true);
      } catch {
        if (request === latest.current) setResults([]);
      } finally {
        if (request === latest.current) setLoading(false);
      }
    }, 200);
  }

  function goTo(r) {
    setOpen(false);
    setQ("");
    setResults([]);
    latest.current++;
    navigate(`/${bookSlug}/sections/${r.section_id}`, {
      state: { match: { blockId: r.block_id, terms: r.terms } },
    });
    onNavigate?.();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (!results.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      const next = (active + step + results.length) % results.length;
      setActive(next);
      document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      goTo(results[active]);
    }
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        role="combobox"
        aria-label="Search this book"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        placeholder="Search this book…"
        value={q}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="h-9 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm shadow-xs transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/80 focus:border-primary/50 focus:ring-[3px] focus:ring-ring"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matches in this book"
          aria-busy={loading}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-[60vh] overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg animate-in fade-in-0 zoom-in-[0.98] scrollbar-thin"
        >
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-3 text-sm text-muted-foreground">
              No matches
            </li>
          )}
          {/* One result per section (its best-matching block), best first. */}
          {results.map((r, i) => (
            <li
              key={`${r.section_id}-${i}`}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                goTo(r);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "cursor-pointer rounded-md px-3 py-2.5 transition-colors",
                i === active && "bg-accent",
              )}
            >
              <div className="text-xs font-medium text-muted-foreground">
                {r.chapter_title}{" "}
                {r.numbering ? `– ${r.numbering} ${r.title}` : ""}
              </div>
              <div
                className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-foreground/90"
                dangerouslySetInnerHTML={{ __html: r.snippet }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
