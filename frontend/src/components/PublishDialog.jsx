import { useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { diffStats, lineDiff, withContext } from "@/lib/diff";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MARK = { same: " ", del: "−", add: "+" };

// The changes a publish would make, line by line in Markdown: the published
// text (`published`) against the saved draft (`draft`, null when there is
// none - then publishing only makes a new section visible).
function Changes({ published, draft }) {
  // Only rendered while the dialog is open, so no need to memoize.
  const diff = lineDiff(published, draft);
  const { added, removed } = diffStats(diff);
  const shown = withContext(diff);
  if (!added && !removed)
    return <p className="text-sm text-muted-foreground">The draft is the same as the published text.</p>;
  return (
    <>
      <p className="flex gap-3 text-sm">
        {added > 0 && <span className="text-success">+{plural(added, "line")}</span>}
        {removed > 0 && <span className="text-destructive">−{plural(removed, "line")}</span>}
      </p>
      <div
        className="max-h-[min(55dvh,32rem)] overflow-auto rounded-lg border bg-muted/40 py-2 font-mono text-[12.5px] leading-relaxed scrollbar-thin"
        role="region"
        aria-label="Changes"
        tabIndex={0}
      >
        {shown.map((line, k) =>
          line.type === "skip" ? (
            <div key={k} className="px-3 py-1 text-center font-sans text-xs text-muted-foreground">
              {plural(line.count, "unchanged line")}
            </div>
          ) : (
            <div
              key={k}
              className={cn(
                "flex whitespace-pre-wrap break-words px-3",
                line.type === "add" && "bg-success/12",
                line.type === "del" && "bg-destructive/10 text-muted-foreground line-through decoration-destructive/40",
              )}
            >
              <span aria-hidden className="w-4 shrink-0 select-none text-muted-foreground">
                {MARK[line.type]}
              </span>
              <span className="sr-only">{line.type === "add" ? "Added: " : line.type === "del" ? "Removed: " : ""}</span>
              <span className="min-w-0 flex-1">{line.text || " "}</span>
            </div>
          ),
        )}
      </div>
    </>
  );
}

export default function PublishDialog({ open, onOpenChange, title, published, draft, isNew, onPublish, onDiscard }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  async function run(kind, action) {
    setBusy(kind);
    setError("");
    try {
      await action();
      onOpenChange(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Review and publish</DialogTitle>
          <DialogDescription>
            {draft !== null
              ? `What readers of “${title}” will see change.`
              : `“${title}” has no text changes; publishing makes it visible to readers.`}
            {isNew && draft !== null && " The section isn’t published yet, so readers will see it for the first time."}
          </DialogDescription>
        </DialogHeader>
        {draft !== null && <Changes published={published} draft={draft} />}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="sm:justify-between">
          {draft !== null ? (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={Boolean(busy)}
              onClick={() => {
                if (window.confirm("Discard the draft? The published text stays; the draft stays in the version history."))
                  run("discard", onDiscard);
              }}
            >
              {busy === "discard" ? <Loader2 className="animate-spin" /> : <Trash2 />}
              Discard draft
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={Boolean(busy)}>
              Cancel
            </Button>
            <Button onClick={() => run("publish", onPublish)} disabled={Boolean(busy)}>
              {busy === "publish" ? <Loader2 className="animate-spin" /> : <Upload />}
              Publish
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
