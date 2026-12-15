import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CircleCheck, Loader2, PencilLine, Upload } from "lucide-react";
import { api } from "../api";
import { useAccount } from "./Account";
import { langAttr, plural, timeAgo } from "@/lib/format";
import Navbar from "./common/Navbar";
import { EmptyState, ErrorState } from "./common/States";
import BookCover from "./library/BookCover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";

// Opens a section straight in its editor (SectionPage reads autoEdit).
const editorLink = (book, sectionId) => ({
  to: `/${book.slug}/sections/${sectionId}`,
  state: { autoEdit: true },
});

const byWhom = (edit) => (edit.mine ? "you" : edit.edited_by || "someone");

function sectionState(section) {
  if (section.changed)
    return section.published
      ? { label: "Unpublished changes", variant: "warning" }
      : { label: "Draft saved", variant: "warning" };
  return { label: "Not published", variant: "secondary" };
}

function Summary({ book }) {
  const parts = [];
  if (book.status === "draft") parts.push("The book isn’t published yet");
  if (book.changed_count)
    parts.push(`${plural(book.changed_count, "section")} with unpublished changes`);
  if (book.status === "published" && book.unpublished_count)
    parts.push(`${plural(book.unpublished_count, "new section")} not published`);
  return <p className="mt-2 text-sm text-muted-foreground">{parts.join(" · ")}</p>;
}

function DraftBook({ book, onPublished }) {
  const last = book.last_edit;
  const [selected, setSelected] = useState(() => new Set());
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const allIds = book.sections.map((s) => s.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));
  function toggle(id, on) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  async function publishSelected() {
    const ids = allIds.filter((id) => selected.has(id));
    if (!window.confirm(`Publish ${plural(ids.length, "section")} of “${book.title}”?`)) return;
    setPublishing(true);
    setError("");
    try {
      await api.post("/api/sections/publish", { ids });
      setSelected(new Set());
      onPublished();
    } catch (e) {
      setError(e.message);
    } finally {
      setPublishing(false);
    }
  }
  return (
    <article className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex gap-5">
        <Link to={`/${book.slug}`} className="w-16 shrink-0 sm:w-20" tabIndex={-1} aria-hidden>
          <BookCover book={book} className="shadow-sm" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 lang={langAttr(book.language)} className="font-serif text-xl font-medium leading-snug">
              <Link to={`/${book.slug}`} className="hover:text-primary">
                {book.title}
              </Link>
            </h2>
            {book.status === "draft" ? (
              <Badge variant="warning">Not published</Badge>
            ) : (
              <Badge variant="secondary">Published</Badge>
            )}
          </div>
          {book.author && <p className="mt-0.5 text-sm text-muted-foreground">{book.author}</p>}
          <Summary book={book} />
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            {last ? (
              <>
                <Button size="sm" asChild>
                  <Link {...editorLink(book, last.id)}>
                    <PencilLine />
                    Continue editing
                  </Link>
                </Button>
                <p className="min-w-0 text-[13px] text-muted-foreground">
                  Last edited {timeAgo(last.edited_at)} by {byWhom(last)}:{" "}
                  <span className="text-foreground">{last.title}</span>
                </p>
              </>
            ) : (
              <Button size="sm" variant="outline" asChild>
                <Link to={`/${book.slug}`}>Open book</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
      {book.sections.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3">
          <label className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
            <Checkbox
              checked={allSelected ? true : selected.size ? "indeterminate" : false}
              onCheckedChange={(on) => setSelected(on === true ? new Set(allIds) : new Set())}
            />
            Select all
          </label>
          <Button
            size="sm"
            variant="soft"
            className="ml-auto"
            disabled={!selected.size || publishing}
            onClick={publishSelected}
          >
            {publishing ? <Loader2 className="animate-spin" /> : <Upload />}
            Publish {selected.size ? plural(selected.size, "section") : "selected"}
          </Button>
          {error && (
            <p role="alert" className="w-full text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      {book.sections.length > 0 && (
        <ul className="mt-2 divide-y" aria-label={`Sections in progress in ${book.title}`}>
          {book.sections.map((s) => {
            const state = sectionState(s);
            return (
              <li key={s.id} className="flex items-center gap-2.5">
                <Checkbox
                  checked={selected.has(s.id)}
                  onCheckedChange={(on) => toggle(s.id, on === true)}
                  aria-label={`Select ${s.title}`}
                />
                <Link
                  {...editorLink(book, s.id)}
                  className="flex min-w-0 flex-1 flex-col gap-1 rounded-md px-2 py-3 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring sm:flex-row sm:items-center sm:gap-4"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">
                      {s.numbering && <span className="mr-1.5 text-muted-foreground tabular-nums">{s.numbering}</span>}
                      {s.title}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">{s.chapter_title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-[13px] text-muted-foreground">
                    <Badge variant={state.variant}>{state.label}</Badge>
                    {s.edited_at && <span>{timeAgo(s.edited_at)} by {byWhom(s)}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
          {book.more_sections > 0 && (
            <li className="py-3 text-[13px] text-muted-foreground">
              …and {plural(book.more_sections, "more section")}
            </li>
          )}
        </ul>
      )}
    </article>
  );
}

// Recent saves and publishes across the library (from the history).
function RecentActivity({ reloadKey }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api
      .get("/api/activity?limit=20")
      .then((d) => setItems(d.activity))
      .catch(() => setItems([]));
  }, [reloadKey]);
  if (!items?.length) return null;
  return (
    <section aria-labelledby="activity-heading" className="mt-14">
      <h2 id="activity-heading" className="mb-3 font-serif text-2xl font-medium tracking-tight">
        Recent activity
      </h2>
      <ol className="divide-y rounded-xl border bg-card px-4">
        {items.map((a) => (
          <li key={a.id} className="flex flex-col gap-0.5 py-3 text-sm sm:flex-row sm:items-baseline sm:gap-3">
            <span className="min-w-0 flex-1">
              <span className="text-muted-foreground">
                {a.mine ? "You" : a.user_name || "Someone"} {a.kind === "published" ? "published" : "saved"}{" "}
              </span>
              <Link to={`/${a.book_slug}/sections/${a.section_id}`} className="font-medium hover:text-primary">
                {a.section_title}
              </Link>
              <span className="text-muted-foreground"> in </span>
              <span lang={langAttr(a.book_language)}>{a.book_title}</span>
            </span>
            <time dateTime={a.created_at} className="shrink-0 text-[13px] text-muted-foreground">
              {timeAgo(a.created_at)}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Work in progress for editors: unpublished books, and published books with
// changes or new sections waiting to be published - with a way back into the
// section edited last.
export default function Drafts() {
  const { editor, ready } = useAccount();
  const [books, setBooks] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (!editor) return;
    api
      .drafts()
      .then((d) => setBooks(d.books))
      .catch((e) => setError(e.message));
  }, [editor, reloadKey]);

  let body;
  if (!ready) body = null;
  else if (!editor)
    body = (
      <EmptyState
        title="For editors"
        description="Sign in with an editor account to see books and changes that aren’t published yet."
      />
    );
  else if (error)
    body = (
      <ErrorState
        title="Drafts couldn’t load"
        message={error}
        onRetry={() => {
          setBooks(null);
          setError("");
          setReloadKey((k) => k + 1);
        }}
      />
    );
  else if (!books)
    body = (
      <div className="grid gap-5" aria-label="Loading drafts">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-40 rounded-xl" />
        ))}
      </div>
    );
  else if (books.length === 0)
    body = (
      <EmptyState
        icon={CircleCheck}
        title="Nothing in progress"
        description="Every book is published, and no section has unpublished changes."
      />
    );
  else
    body = (
      <div className="grid gap-5">
        {books.map((b) => (
          <DraftBook
            key={b.id}
            book={b}
            onPublished={() => setReloadKey((k) => k + 1)}
          />
        ))}
      </div>
    );

  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-8 sm:px-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
          <Link to="/">
            <ArrowLeft /> Library
          </Link>
        </Button>
        <header className="mb-8 mt-6">
          <h1 className="font-serif text-4xl font-medium tracking-tight">Drafts</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
            Books that aren’t published yet, and published books with changes waiting.
            Most recently edited first.
            {books?.length > 0 && <> {plural(books.length, "book")} in progress.</>}
          </p>
        </header>
        {body}
        {editor && <RecentActivity reloadKey={reloadKey} />}
      </main>
    </div>
  );
}
