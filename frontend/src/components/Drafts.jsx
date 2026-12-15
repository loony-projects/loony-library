import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CircleCheck, PencilLine } from "lucide-react";
import { api } from "../api";
import { useAccount } from "./Account";
import { langAttr, plural, timeAgo } from "@/lib/format";
import Navbar from "./common/Navbar";
import { EmptyState, ErrorState } from "./common/States";
import BookCover from "./library/BookCover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

function DraftBook({ book }) {
  const last = book.last_edit;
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
        <ul className="mt-5 divide-y border-t" aria-label={`Sections in progress in ${book.title}`}>
          {book.sections.map((s) => {
            const state = sectionState(s);
            return (
              <li key={s.id}>
                <Link
                  {...editorLink(book, s.id)}
                  className="-mx-2 flex flex-col gap-1 rounded-md px-2 py-3 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring sm:flex-row sm:items-center sm:gap-4"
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
          <DraftBook key={b.id} book={b} />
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
      </main>
    </div>
  );
}
