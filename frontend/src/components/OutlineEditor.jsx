import { useEffect, useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, Check, Combine, Ellipsis, GripVertical, Scissors } from "lucide-react";
import { api } from "../api";
import { cn } from "@/lib/utils";
import { InlineMessage } from "./common/States";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Pick the subheading to split a section at: it and what follows become a
// new section after this one (backend: POST /sections/:id/split). Mounted
// per section (keyed), so it loads that section's blocks once.
function SplitDialog({ section, onClose, onSplit }) {
  const [blocks, setBlocks] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api
      .section(section.id)
      .then((d) => setBlocks(d.blocks))
      .catch((e) => setError(e.message));
  }, [section.id]);
  const headings = (blocks || []).map((b, k) => ({ ...b, k })).filter((b) => b.block_type === "subheading" && b.k > 0);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Split “{section.title}”</DialogTitle>
          <DialogDescription>
            The subheading you pick, and everything after it, becomes a new section right after this one,
            named after the subheading. Its subsections move with that part.
          </DialogDescription>
        </DialogHeader>
        {error && <InlineMessage tone="error">{error}</InlineMessage>}
        {!blocks && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {blocks && headings.length === 0 && (
          <p className="text-sm text-muted-foreground">This section has no subheadings to split at.</p>
        )}
        {headings.length > 0 && (
          <ul className="grid max-h-80 gap-1 overflow-y-auto scrollbar-thin" aria-label="Subheadings">
            {headings.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
                  onClick={async () => {
                    try {
                      await onSplit(h.id);
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  <Scissors className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{h.content.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function OutlineEditor({ toc, refresh, open, onOpenChange }) {
  const [error, setError] = useState(""),
    [drag, setDrag] = useState(null),
    [over, setOver] = useState(null),
    [splitting, setSplitting] = useState(null);
  const navigate = useNavigate();
  const reading = useMatch("/:bookSlug/sections/:id");
  async function split(blockId) {
    const d = await api.post(`/api/sections/${splitting.id}/split`, { block_id: blockId });
    setSplitting(null);
    setError("");
    await refresh();
    return d;
  }
  async function merge(n, previous) {
    if (
      !window.confirm(
        `Merge “${n.title}” into “${previous.title}”? Its text goes at the end of “${previous.title}” under a subheading, and “${n.title}” is removed.`,
      )
    )
      return;
    try {
      const d = await api.post(`/api/sections/${n.id}/merge`, {});
      setError("");
      await refresh();
      // The section being read no longer exists: show where its text went.
      if (reading?.params.id === n.id) navigate(`/${reading.params.bookSlug}/sections/${d.section.id}`, { replace: true });
    } catch (e) {
      setError(e.message);
    }
  }
  async function move(kind, nodes, from, to) {
    if (to < 0 || to >= nodes.length || from === to) return;
    try {
      const ids = nodes.map((n) => n.id);
      ids.splice(to, 0, ids.splice(from, 1)[0]);
      await api.put("/api/reorder", { kind, ids });
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  function list(nodes, kind, depth = 0) {
    return (
      <ol className={cn("grid gap-1.5", depth > 0 && "ml-4 mt-1.5 border-l pl-3")}>
        {nodes.map((n, i) => (
          <li
            key={n.id}
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              setDrag({
                kind,
                ids: nodes.map((x) => x.id).join(","),
                index: i,
              });
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(n.id);
            }}
            onDragLeave={() => setOver((o) => (o === n.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (
                drag?.kind === kind &&
                drag.ids === nodes.map((x) => x.id).join(",")
              )
                move(kind, nodes, drag.index, i);
              setDrag(null);
              setOver(null);
            }}
            onDragEnd={() => {
              setDrag(null);
              setOver(null);
            }}
          >
            <form
              className={cn(
                "group flex items-center gap-1.5 rounded-lg border bg-card p-1.5 pl-1 shadow-xs transition-[border-color,box-shadow]",
                over === n.id && drag && "border-primary/60 ring-[3px] ring-ring/40",
              )}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const f = Object.fromEntries(new FormData(e.currentTarget));
                  await api.patch(`/api/${kind}/${n.id}`, f);
                  await refresh();
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground/60" aria-hidden />
              {kind === "chapters" && (
                <input
                  name="number"
                  aria-label={`Number for ${n.title}`}
                  placeholder="#"
                  defaultValue={n.number || ""}
                  className="h-8 w-10 rounded-md bg-transparent px-1.5 text-center text-sm tabular-nums text-muted-foreground outline-none hover:bg-accent focus:bg-card focus:ring-[3px] focus:ring-ring"
                />
              )}
              <input
                name="title"
                required
                aria-label="Title"
                defaultValue={n.title}
                key={n.title}
                className={cn(
                  "h-8 min-w-0 flex-1 rounded-md bg-transparent px-2 text-sm outline-none hover:bg-accent focus:bg-card focus:ring-[3px] focus:ring-ring",
                  kind === "chapters" && "font-medium",
                )}
              />
              <div className="flex shrink-0 items-center opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <Button type="submit" variant="ghost" size="icon-sm" aria-label={`Rename ${n.title}`} title="Save name">
                  <Check />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${n.title} up`}
                  disabled={i === 0}
                  onClick={() => move(kind, nodes, i, i - 1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${n.title} down`}
                  disabled={i === nodes.length - 1}
                  onClick={() => move(kind, nodes, i, i + 1)}
                >
                  <ArrowDown />
                </Button>
                {kind === "sections" && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`More actions for ${n.title}`}>
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setSplitting(n)}>
                        <Scissors />
                        Split at a subheading…
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={i === 0} onSelect={() => merge(n, nodes[i - 1])}>
                        <Combine />
                        Merge into the section above
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </form>
            {(n.sections || n.children || []).length > 0 &&
              list(n.sections || n.children, "sections", depth + 1)}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Edit & reorder contents</SheetTitle>
          <SheetDescription>
            Drag siblings to reorder, or use the arrows. Press Enter to save a name. A section’s “…” menu
            splits it at a subheading or merges it into the one above.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 scrollbar-thin">
          {error && <InlineMessage tone="error" className="mb-4">{error}</InlineMessage>}
          {toc.chapters.length ? (
            list(toc.chapters, "chapters")
          ) : (
            <p className="py-8 text-center text-muted-foreground">No chapters yet.</p>
          )}
        </div>
      </SheetContent>
      {splitting && (
        <SplitDialog key={splitting.id} section={splitting} onClose={() => setSplitting(null)} onSplit={split} />
      )}
    </Sheet>
  );
}
