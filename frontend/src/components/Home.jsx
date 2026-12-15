import { useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import { BookDashed, BookOpen, Palette, Play } from "lucide-react";
import { api } from "../api";
import { useAccount } from "./Account";
import ReadingSkeleton from "./common/ReadingSkeleton";
import { EmptyState } from "./common/States";
import BookCover from "./library/BookCover";
import { Button } from "@/components/ui/button";
import { formatLanguage, langAttr, plural } from "@/lib/format";
import { lastVisit } from "@/lib/readingState";
import { groupByParts, isMatter, sectionsInOrder, startSection } from "@/lib/toc";
import { cn } from "@/lib/utils";

// Where this reader left the book: the server's place for a signed-in
// reader (any device), or this device's newest saved position - whichever
// is newer. Null when they haven't started.
function useLastPlace(bookSlug, toc) {
  const { user } = useAccount();
  const [server, setServer] = useState(null);
  useEffect(() => {
    if (!user) return;
    let live = true;
    api
      .get("/api/me")
      .then((d) => live && setServer(d.reading.find((r) => r.slug === bookSlug) ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user, bookSlug]);
  if (!toc) return null;
  const sections = sectionsInOrder(toc);
  const local = lastVisit(bookSlug);
  const fromServer = user && server ? { sectionId: server.section_id, at: Date.parse(server.updated_at) } : null;
  const newest = [fromServer, local].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  return newest ? (sections.find((s) => s.id === newest.sectionId) ?? null) : null;
}

const firstSection = (chapter) => chapter.sections[0];

function Contents({ toc, bookSlug, lang }) {
  const row = (c) => {
    const first = firstSection(c);
    const quiet = isMatter(c);
    const label = (
      <>
        {c.number && <span className="w-8 shrink-0 tabular-nums text-muted-foreground">{c.number}</span>}
        <span className="min-w-0">{c.title}</span>
      </>
    );
    return (
      <li key={c.id}>
        {first ? (
          <Link
            to={`/${bookSlug}/sections/${first.id}`}
            className={cn(
              "flex gap-2 rounded-md px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring",
              quiet ? "text-[13.5px] text-muted-foreground" : "text-[15px]",
            )}
          >
            {label}
          </Link>
        ) : (
          <span className="flex gap-2 px-2 py-1.5 text-[15px] text-muted-foreground">{label}</span>
        )}
      </li>
    );
  };
  return (
    <section aria-labelledby="contents-heading" className="mt-14">
      <h2 id="contents-heading" className="mb-3 font-serif text-2xl font-medium tracking-tight">
        Contents
      </h2>
      <ol lang={lang} className="grid gap-0.5">
        {groupByParts(toc.chapters).map((node) =>
          node.chapters ? (
            <li key={node.id} className="mt-3 first:mt-0">
              <ol aria-label={node.title} className="grid gap-0.5">
                {row(node)}
                <li>
                  <ol className="ml-3 grid gap-0.5 border-l pl-2">{node.chapters.map(row)}</ol>
                </li>
              </ol>
            </li>
          ) : (
            row(node)
          ),
        )}
      </ol>
    </section>
  );
}

// A book's own page - its title page: the cover, what it is, a way in
// (continue where you left off, or start past the front pages), and its
// contents. The sidebar's cover leads here.
export default function Home() {
  const { bookSlug } = useParams();
  const { editor } = useAccount();
  const { toc, book } = useOutletContext();
  const last = useLastPlace(bookSlug, toc);

  if (!toc || !book) return <ReadingSkeleton />;
  const start = startSection(toc);
  if (!start)
    return (
      <EmptyState
        icon={BookDashed}
        title="No content found"
        description={
          editor
            ? "This book has no sections yet. Add a chapter from the contents panel to begin."
            : "This book doesn’t have any published sections yet."
        }
      />
    );

  const chapterCount = toc.chapters.filter((c) => c.number).length;
  const imprint = [book.edition && (/^\d+(?:st|nd|rd|th)?$/i.test(book.edition.trim()) ? `${book.edition} edition` : book.edition), book.publisher, book.published_year]
    .filter(Boolean)
    .join(" · ");
  const authors = book.authors?.length ? book.authors : null;
  const continuing = last && last.id !== start.id;

  return (
    <article>
      <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-end">
        <div className="w-44 shrink-0 sm:w-52">
          <BookCover book={book} />
        </div>
        <div className="min-w-0 text-center sm:pb-2 sm:text-left">
          {book.category_name && <p className="text-[13px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{book.category_name}</p>}
          <h1 lang={langAttr(book.language)} className="mt-2 font-serif text-3xl font-medium leading-tight tracking-tight text-balance sm:text-4xl">{book.title}</h1>
          {(authors || book.author) && (
            <p lang={langAttr(book.language)} className="mt-3 text-[15px]">
              {authors
                ? authors.map((a, i) => (
                    <span key={a.id}>
                      {i > 0 && ", "}
                      <Link to={`/authors/${a.id}`} className="underline-offset-4 hover:text-primary hover:underline">
                        {a.name}
                      </Link>
                    </span>
                  ))
                : book.author}
            </p>
          )}
          <p className="mt-2 text-[13px] text-muted-foreground">
            {[imprint, chapterCount > 0 && plural(chapterCount, "chapter"), book.language && book.language !== "und" && formatLanguage(book.language)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5 sm:justify-start">
            {continuing && (
              <Button asChild>
                <Link to={`/${bookSlug}/sections/${last.id}`}>
                  <Play /> Continue reading
                </Link>
              </Button>
            )}
            <Button asChild variant={continuing ? "outline" : "default"}>
              <Link to={`/${bookSlug}/sections/${start.id}`}>
                <BookOpen /> {continuing ? "From the start" : "Start reading"}
              </Link>
            </Button>
            {editor && (
              <Button asChild variant="ghost" className="text-muted-foreground">
                <Link to={`/cover-designer/${bookSlug}`}>
                  <Palette /> Design cover
                </Link>
              </Button>
            )}
          </div>
          {continuing && (
            <p className="mt-3 text-[13px] text-muted-foreground">
              You were at <span lang={langAttr(book.language)}>{last.title}</span>
            </p>
          )}
        </div>
      </div>
      <Contents toc={toc} bookSlug={bookSlug} lang={langAttr(book.language)} />
    </article>
  );
}
