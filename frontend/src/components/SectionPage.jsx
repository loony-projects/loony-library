import { useAccount } from "./Account";
import { Annotations, SectionNavigation } from "./ReadingTools";
import { Suspense, useEffect, useState } from "react";
import { lazyPart } from "@/lib/lazy";

// Editors only: downloaded when an editor starts editing or reviewing.
const MarkdownEditor = lazyPart(() => import("./MarkdownEditor"));
const PublishDialog = lazyPart(() => import("./PublishDialog"));
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useOutletContext,
} from "react-router-dom";
import { ChevronRight, History, Pencil, Printer, RotateCcw, Upload } from "lucide-react";
import { api } from "../api";
import { blocksToMarkdown } from "../markdown";
import { formatDate, langAttr } from "@/lib/format";
import Block from "./Blocks";
import ImageLightbox from "./ImageLightbox";
import { imageFromClick } from "@/lib/images";
import { OnThisPageAside, OnThisPageMenu } from "./OnThisPage";
import { subheadingsOf } from "@/lib/headings";
import { highlightTerms, holdInView } from "@/lib/jump";
import { partOfChapter, sectionsInOrder } from "@/lib/toc";
import useReadingPlace from "./useReadingPlace";
import BlockLink from "./BlockLink";
import ReadingProgress from "./ReadingProgress";
import SelectionLookup from "./SelectionLookup";
import SearchBox from "./SearchBox";
import ReadingSkeleton from "./common/ReadingSkeleton";
import { EmptyState, ErrorState } from "./common/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";

export default function SectionPage() {
  const { id } = useParams();
  return <SectionContent key={id} />;
}

function SectionContent() {
  const { id, bookSlug } = useParams();
  const { editor } = useAccount();
  const { toc, refresh, book } = useOutletContext();
  const lang = langAttr(book?.language);
  const [editorReady, setEditorReady] = useState(false);
  const [draft, setDraft] = useState(null),
    [revisions, setRevisions] = useState([]),
    [notice, setNotice] = useState(""),
    [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    setDraft(null);
    setRevisions([]);
    if (editor)
      Promise.all([
        api.get(`/api/sections/${id}/editor`),
        api.get(`/api/sections/${id}/revisions`),
      ])
        .then(([d, r]) => {
          setDraft(d.draft_markdown);
          setRevisions(r.revisions);
          setEditorReady(true);
        })
        .catch((e) => setNotice(e.message));
  }, [id, editor]);
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(Boolean(location.state?.autoEdit));
  // The image being shown enlarged (click or Enter on one in the text).
  const [zoomed, setZoomed] = useState(null);

  useEffect(() => {
    setData(null);
    setError(null);
    let active = true;
    api
      .section(id)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    // A section just created via the sidebar's "+" arrives here with
    // autoEdit so it opens straight into the editor instead of showing an
    // empty page first; consumed once so back/forward don't reopen it.
    if (location.state?.autoEdit) {
      setEditing(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state?.autoEdit, location.pathname, navigate]);

  // A link to one of the section's headings (#anchor, see OnThisPage): jump
  // to it once the section has rendered.
  const loadedId = data?.section?.id;
  // Or to a block (#b-1a2b3c4d: the start of its id, see BlockLink), which
  // flashes like a search match.
  useEffect(() => {
    if (!loadedId || !location.hash) return undefined;
    const hash = decodeURIComponent(location.hash.slice(1));
    const block = /^b-([0-9a-f]{8})$/.exec(hash)?.[1];
    const el = block
      ? document.querySelector(`.section-content [data-block^="${block}"]`)?.firstElementChild
      : document.getElementById(hash);
    if (!el) return undefined;
    const release = holdInView(el, { block: block ? "center" : "start" });
    if (!block) return release;
    el.classList.add("search-target");
    const unflash = setTimeout(() => el.classList.remove("search-target"), 2600);
    return () => {
      release();
      clearTimeout(unflash);
      el.classList.remove("search-target");
    };
  }, [loadedId, location.hash]);

  // Opened from a search result (state.match: the matching block and the
  // words that matched): scroll to that block, flash it, and highlight the
  // words in the section until the reader leaves it.
  const match = location.state?.match;
  useEffect(() => {
    if (!loadedId || !match || editing) return undefined;
    const root = document.querySelector(".section-content");
    const unhighlight = highlightTerms(root, match.terms ?? [], "search-match");
    const target = match.blockId && root?.querySelector(`[data-block="${CSS.escape(match.blockId)}"]`)?.firstElementChild;
    if (!target) return unhighlight;
    const release = holdInView(target, { block: "center" });
    target.classList.add("search-target");
    const unflash = setTimeout(() => target.classList.remove("search-target"), 2600);
    return () => {
      release();
      unhighlight();
      clearTimeout(unflash);
      target.classList.remove("search-target");
    };
  }, [loadedId, match, editing]);

  const progress = useReadingPlace({
    bookSlug,
    sectionId: id,
    ready: Boolean(loadedId) && !editing,
    restore: !location.hash && !match,
  });

  if (error)
    return <ErrorState title="Couldn’t load this section" message={error} />;
  if (!data) return <ReadingSkeleton />;

  const { section, breadcrumbs, children, blocks } = data;

  // Saving persists but doesn't leave the editor - see MarkdownEditor's own
  // save/close split. Keep data.blocks in sync so the read view is current
  // whenever the user does close it.
  // Autosaves pass the entry they update (replaceRevision) and, when the
  // page is going away, keepalive; returns { revision_id }.
  async function handleSave(markdown, options) {
    const saved = await api.saveDraft(id, markdown, options);
    setDraft(markdown);
    if (!options?.keepalive)
      api
        .get(`/api/sections/${id}/revisions`)
        .then((history) => setRevisions(history.revisions))
        .catch(() => {});
    return saved;
  }

  // From the review dialog, which shows any error.
  async function refreshHistory() {
    const r = await api.get(`/api/sections/${id}/revisions`);
    setRevisions(r.revisions);
  }
  async function publish() {
    await api.post(`/api/sections/${id}/publish`, {});
    setData(await api.section(id));
    setDraft(null);
    await Promise.all([refreshHistory(), refresh()]);
    setNotice("Published");
  }
  async function discard() {
    await api.del(`/api/sections/${id}/draft`);
    setDraft(null);
    await refreshHistory();
    setNotice("Draft discarded. Its last save is in the version history.");
  }

  async function restore(revisionId) {
    try {
      await api.post(`/api/sections/${id}/restore/${revisionId}`, {});
      const d = await api.get(`/api/sections/${id}/editor`);
      setDraft(d.draft_markdown);
      setEditing(false);
      setNotice("Version restored as a draft. Edit to review, then publish.");
    } catch (e) {
      setNotice(e.message);
    }
  }

  const trail = breadcrumbs.slice(0, -1);
  const headings = editing ? [] : subheadingsOf(blocks);
  const anchors = new Map(headings.map((h) => [h.id, h.anchor]));
  const chapter = toc?.chapters.find((c) => c.id === section.chapter_id);
  const part = chapter ? partOfChapter(toc, chapter.id) : null;
  // A chapter that is this one page says the same words as its heading:
  // the breadcrumb leaves it out (the number moves above the heading).
  const same = (a, b) => a?.trim().toLocaleLowerCase() === b?.trim().toLocaleLowerCase();
  const echoesChapter = chapter && trail.length === 0 && same(chapter.title, section.title);
  const crumbs = [part, echoesChapter ? null : chapter].filter(Boolean);
  const order = sectionsInOrder(toc);
  const onward = order[order.findIndex((x) => x.id === section.id) + 1] ?? null;
  // A printed index points at page numbers, which mean nothing here.
  const isIndex = /^index$/i.test(section.title.trim()) || chapter?.role === "index";
  const eyebrow = section.numbering ? `§ ${section.numbering}` : echoesChapter && chapter.number ? `${chapter.role === "part" ? "Part" : "Chapter"} ${chapter.number}` : null;

  return (
    <article className="relative animate-in fade-in-0 duration-300">
      {!editing && <ReadingProgress value={progress} />}
      {/* Bodo and Hindi books: look up a selected word in the dictionaries. */}
      {!editing && (["brx", "hi"].includes(book?.language) || book?.category_slug?.startsWith("bodo-")) && <SelectionLookup />}
      <OnThisPageAside headings={headings} lang={lang} />
      {(crumbs.length > 0 || trail.length > 0) && (
        <nav aria-label="Breadcrumb" className="mb-5">
          <ol lang={lang} className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
            {/* Part › Chapter › parent sections; the part and chapter open
                at their first section. */}
            {crumbs.map((c, i) => {
              const first = c.sections[0];
              const label = `${c.number ? `${c.number}. ` : ""}${c.title}`;
              return (
                <li key={c.id} className="flex items-center gap-1 font-medium text-foreground/70">
                  {i > 0 && <ChevronRight className="size-3.5 opacity-60" />}
                  {first && first.id !== section.id ? (
                    <Link to={`/${bookSlug}/sections/${first.id}`} className="rounded-sm transition-colors hover:text-foreground">
                      {label}
                    </Link>
                  ) : (
                    label
                  )}
                </li>
              );
            })}
            {trail.map((b, i) => (
              <li key={b.id} className="flex items-center gap-1">
                {(i > 0 || crumbs.length > 0) && <ChevronRight className="size-3.5 opacity-60" />}
                <Link
                  to={`/${bookSlug}/sections/${b.id}`}
                  className="rounded-sm transition-colors hover:text-foreground"
                >
                  {b.numbering ? `${b.numbering} ${b.title}` : b.title}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <header className="mb-10">
        {eyebrow && (
          <p className="mb-3 font-sans text-[13px] font-semibold tabular-nums tracking-wide text-primary">
            {eyebrow}
          </p>
        )}
        <h1 lang={lang} className="font-serif text-[2.1rem] font-medium leading-[1.12] tracking-[-0.015em] text-balance sm:text-[2.75rem]">
          {section.title}
        </h1>

        <div className="no-print mt-6 flex flex-wrap items-center gap-2 border-b pb-5">
          {editor && (
            <>
              <Badge variant={section.status === "published" ? "success" : "secondary"} className="capitalize">
                {section.status}
              </Badge>
              {draft !== null && <Badge variant="warning">Unpublished changes</Badge>}
            </>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <OnThisPageMenu headings={headings} lang={lang} />
            <Tooltip content="Print chapter / PDF">
              <Button variant="ghost" size="icon-sm" asChild className="text-muted-foreground hover:text-foreground">
                <Link to={`/${bookSlug}/print/${section.chapter_id}`} aria-label="Print chapter / PDF">
                  <Printer />
                </Link>
              </Button>
            </Tooltip>
            {editor && (
              <>
                <DropdownMenu>
                  <Tooltip content="Version history / undo">
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Version history" className="text-muted-foreground hover:text-foreground">
                        <History />
                      </Button>
                    </DropdownMenuTrigger>
                  </Tooltip>
                  <DropdownMenuContent className="max-h-80 w-72 overflow-y-auto">
                    <DropdownMenuLabel>Version history</DropdownMenuLabel>
                    {revisions.length === 0 && (
                      <p className="px-2.5 pb-2 text-sm text-muted-foreground">No earlier versions yet.</p>
                    )}
                    {revisions.map((r) => (
                      <DropdownMenuItem key={r.id} onSelect={() => restore(r.id)}>
                        <RotateCcw />
                        <span className="min-w-0 flex-1">
                          <span className="block">{formatDate(r.created_at)}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {/* A publish snapshots the text it replaced. */}
                            {r.kind === "published" ? "Before a publish" : "Saved"}
                            {r.user_name && ` · ${r.user_name}`}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground">Restore</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {(draft !== null || section.status === "draft") && (
                  <Button variant="soft" size="sm" onClick={() => setReviewing(true)} disabled={!editorReady}>
                    <Upload />
                    Review & publish
                  </Button>
                )}
                {!editing && (
                  <Button size="sm" disabled={!editorReady} onClick={() => setEditing(true)}>
                    <Pencil />
                    Edit
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
        {editor && notice && (
          <p role="status" className="no-print mt-3 text-sm text-muted-foreground">
            {notice}
          </p>
        )}
      </header>

      {editor && editorReady && reviewing && (
        <Suspense fallback={null}>
        <PublishDialog
          open={reviewing}
          onOpenChange={setReviewing}
          title={section.title}
          published={blocksToMarkdown(blocks)}
          draft={draft}
          isNew={section.status === "draft"}
          onPublish={publish}
          onDiscard={discard}
        />
        </Suspense>
      )}
      {isIndex && blocks.length > 0 && !editing && (
        <div className="no-print mb-8 grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
          <p className="text-[14px] text-muted-foreground">
            This is the printed book’s index, and its page numbers don’t apply here. To find where a term is
            discussed, search the book:
          </p>
          <SearchBox toc={toc} placeholder="A term from the index…" />
        </div>
      )}
      {editing && editor && editorReady ? (
        <Suspense fallback={<ReadingSkeleton />}>
        <MarkdownEditor
          title={
            section.numbering
              ? `${section.numbering} ${section.title}`
              : section.title
          }
          initialValue={draft ?? blocksToMarkdown(blocks)}
          onSave={handleSave}
          onCancel={() => setEditing(false)}
        />
        </Suspense>
      ) : blocks.length === 0 ? (
        <EmptyState
          className="section-content rounded-xl border border-dashed py-12"
          title={editor ? "Nothing here yet" : "A heading page"}
          description={
            children.length
              ? "This section is an introduction to the parts below."
              : editor
                ? "Start writing this section."
                : "This page has no text of its own; the book goes on in the next page."
          }
          action={
            editor && editorReady ? (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil /> Write
              </Button>
            ) : (
              // A heading-only page: the way on, rather than a dead end.
              onward && (
                <Button variant="outline" asChild>
                  <Link to={`/${bookSlug}/sections/${onward.id}`}>
                    Continue to <span lang={lang}>{onward.title}</span> <ChevronRight />
                  </Link>
                </Button>
              )
            )
          }
        />
      ) : (
        <div
          lang={lang}
          className="section-content reading"
          onClick={(e) => {
            const image = imageFromClick(e);
            if (image) setZoomed(image);
          }}
        >
          {blocks.map((block) => (
            // display: contents - no box, so layout and margins are unchanged;
            // data-block lets a search result find its block.
            <div key={block.id} data-block={block.id} className="contents">
              <Block block={block} anchor={anchors.get(block.id)} />
            </div>
          ))}
        </div>
      )}
      {blocks.length > 0 && !editing && <BlockLink key={id} />}

      {children.length > 0 && (
        <nav aria-labelledby="in-this-section" className="mt-14">
          <h2 id="in-this-section" className="mb-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            In this section
          </h2>
          <ul lang={lang} className="divide-y rounded-lg border bg-card">
            {children.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/${bookSlug}/sections/${c.id}`}
                  className="group flex items-center gap-3 px-4 py-3.5 transition-colors first:rounded-t-lg last:rounded-b-lg hover:bg-accent/50"
                >
                  {c.numbering && (
                    <span className="w-10 shrink-0 text-sm tabular-nums text-muted-foreground">{c.numbering}</span>
                  )}
                  <span className="flex-1 font-serif text-[17px] group-hover:text-primary">{c.title}</span>
                  <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <ImageLightbox image={zoomed} onClose={() => setZoomed(null)} />
      <Annotations id={id} />
      <SectionNavigation id={id} slug={bookSlug} toc={toc} lang={lang} bookTitle={book?.title} />
    </article>
  );
}
