import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Languages, Loader2, X } from "lucide-react";
import { api } from "../api";
import { LookupResults } from "./WordLookup";

const MAX_WORDS = 3;
const MAX_CHARS = 40;

// Select a word (up to a few) in the text, and a "Look up" button appears
// under it; pressed, it shows the word's meanings from the library's
// dictionaries and glossaries. For books in Bodo and Hindi, where most
// readers will want it.
export default function SelectionLookup({ container = ".section-content" }) {
  const [anchor, setAnchor] = useState(null); // { x, y, word }
  const [panel, setPanel] = useState(null); // { x, y, word, results | null, error }
  const panelRef = useRef(null);

  useEffect(() => {
    let timer;
    const check = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      const root = document.querySelector(container);
      if (!sel || sel.isCollapsed || !text || text.length > MAX_CHARS || text.split(/\s+/).length > MAX_WORDS || !root?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        setAnchor(null);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      // Under the selection: phones put their own menu above it.
      setAnchor({ x: rect.left + rect.width / 2, y: rect.bottom + 8, word: text.replace(/[.,;:!?।॥"'“”‘’()]+$/u, "") });
    };
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(check, 200);
    };
    const hide = () => setAnchor(null);
    document.addEventListener("selectionchange", onChange);
    window.addEventListener("scroll", hide, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      window.removeEventListener("scroll", hide);
    };
  }, [container]);

  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e) => e.key === "Escape" && setPanel(null);
    const onDown = (e) => !panelRef.current?.contains(e.target) && setPanel(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [panel]);

  function open() {
    const { x, y, word } = anchor;
    setAnchor(null);
    setPanel({ x, y, word, results: null, error: "" });
    api
      .lookup(word, 8)
      .then((d) => setPanel((p) => p && p.word === word && { ...p, results: d.results }))
      .catch((e) => setPanel((p) => p && p.word === word && { ...p, error: e.message }));
  }

  const place = (x, y, width) => ({
    left: Math.max(8, Math.min(x - width / 2, window.innerWidth - width - 8)),
    top: Math.min(y, window.innerHeight - 56),
  });

  return (
    <>
      {anchor && !panel && (
        <button
          type="button"
          // Keep the selection: the button mustn't take it away on press.
          onPointerDown={(e) => e.preventDefault()}
          onClick={open}
          className="fixed z-50 inline-flex h-9 items-center gap-1.5 rounded-full border bg-popover px-3.5 text-[13px] font-medium text-popover-foreground shadow-lg outline-none animate-in fade-in-0 zoom-in-95 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
          style={place(anchor.x, anchor.y, 110)}
        >
          <Languages className="size-4 text-primary" /> Look up
        </button>
      )}
      {panel && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`Meanings of ${panel.word}`}
          className="fixed z-50 grid max-h-[min(26rem,60vh)] w-[min(22rem,calc(100vw-1rem))] grid-rows-[auto_1fr_auto] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95"
          style={place(panel.x, Math.min(panel.y, window.innerHeight - 320), Math.min(352, window.innerWidth - 16))}
        >
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
            <p className="min-w-0 truncate font-serif text-[17px] font-medium">{panel.word}</p>
            <button type="button" aria-label="Close" onClick={() => setPanel(null)} className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-3">
            {panel.error ? (
              <p className="text-sm text-destructive">{panel.error}</p>
            ) : !panel.results ? (
              <Loader2 aria-label="Looking up" className="size-4 animate-spin text-muted-foreground" />
            ) : panel.results.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not in the dictionaries or glossaries.</p>
            ) : (
              <LookupResults results={panel.results} query={panel.word} compact />
            )}
          </div>
          <Link to={`/lookup?q=${encodeURIComponent(panel.word)}`} className="border-t px-4 py-2.5 text-[13px] font-medium text-primary hover:bg-accent">
            All results in Word lookup
          </Link>
        </div>
      )}
    </>
  );
}
