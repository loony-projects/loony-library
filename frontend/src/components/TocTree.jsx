import { useState, useSyncExternalStore } from "react";
import { NavLink, useMatch, useParams } from "react-router-dom";
import { Check, ChevronRight, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { groupByParts, isMatter } from "@/lib/toc";
import { chapterProgress, readSections, subscribeRead } from "@/lib/readingState";

// How much of a chapter this device has read to the end: a ring that
// fills, then a tick.
function ProgressRing({ read, total }) {
  if (!read || !total) return null;
  const label = `${read} of ${total} sections read`;
  if (read >= total)
    return (
      <span title={label} aria-label={label} role="img" className="ml-auto mt-px shrink-0 text-success">
        <Check className="size-3.5" />
      </span>
    );
  const r = 5;
  const length = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 14 14" className="ml-auto mt-px size-3.5 shrink-0 -rotate-90" role="img" aria-label={label}>
      <title>{label}</title>
      <circle cx="7" cy="7" r={r} fill="none" strokeWidth="2" className="stroke-border" />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-primary/70"
        strokeDasharray={`${(read / total) * length} ${length}`}
      />
    </svg>
  );
}
import { useAccount } from "./Account";

function RowActions({ addLabel, deleteLabel, onAdd, onDelete }) {
  return (
    <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100">
      <button
        type="button"
        className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary"
        title={addLabel}
        aria-label={addLabel}
        onClick={onAdd}
      >
        <Plus className="size-3.5" />
      </button>
      <button
        type="button"
        className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
        title={deleteLabel}
        aria-label={deleteLabel}
        onClick={onDelete}
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}

function TocSection({ section, bookSlug, editor, read, onAddSubsection, onDeleteSection }) {
  return (
    <li>
      <div className="group/row flex items-center gap-1">
        <NavLink
          to={`/${bookSlug}/sections/${section.id}`}
          className={({ isActive }) =>
            cn(
              "flex min-w-0 flex-1 gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] leading-snug transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
              isActive
                ? "bg-primary-soft font-medium text-primary-soft-foreground"
                : "text-foreground/80 hover:bg-accent hover:text-foreground",
            )
          }
        >
          {section.numbering && (
            <span className="shrink-0 tabular-nums text-muted-foreground">{section.numbering}</span>
          )}
          <span className="min-w-0">{section.title}</span>
          {read.has(section.id) && (
            <Check aria-label="Read" className="ml-auto mt-0.5 size-3.5 shrink-0 text-muted-foreground/60" />
          )}
        </NavLink>
        {editor && (
          <RowActions
            addLabel="Add subsection"
            deleteLabel="Delete section"
            onAdd={() => onAddSubsection(section.chapter_id, section.id)}
            onDelete={() => onDeleteSection(section.id, section.title)}
          />
        )}
      </div>
      {section.children.length > 0 && (
        <ul className="ml-3.5 mt-0.5 grid gap-0.5 border-l pl-2">
          {section.children.map((child) => (
            <TocSection
              key={child.id}
              section={child}
              bookSlug={bookSlug}
              editor={editor}
              read={read}
              onAddSubsection={onAddSubsection}
              onDeleteSection={onDeleteSection}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function containsSection(sections, id) {
  return sections.some((s) => s.id === id || containsSection(s.children, id));
}

// The book's contents: chapters only (grouped under their parts, if the
// book has any), each one opening to show its sections
// when clicked. On opening a book every chapter starts collapsed (the one
// being read is highlighted); after that, moving into another chapter -
// next/previous, search, a link - opens that chapter by itself.
export default function TocTree({
  chapters,
  onAddSection,
  onAddSubsection,
  onDeleteChapter,
  onDeleteSection,
}) {
  const { bookSlug } = useParams();
  const { editor } = useAccount();
  const read = useSyncExternalStore(subscribeRead, () => readSections(bookSlug));
  const match = useMatch("/:bookSlug/sections/:id");
  const currentChapterId = match
    ? chapters.find((c) => containsSection(c.sections, match.params.id))?.id
    : undefined;

  const [expanded, setExpanded] = useState(() => new Set());
  // Open the current chapter whenever the reader moves into another one
  // (adjusting state during render, not in an effect). `null` = no chapter
  // seen yet: the first one a page lands on (a link straight into the book)
  // is only highlighted.
  const [openedFor, setOpenedFor] = useState(currentChapterId ?? null);
  if (currentChapterId !== openedFor && !(openedFor === null && currentChapterId === undefined)) {
    setOpenedFor(currentChapterId);
    if (currentChapterId && openedFor !== null && !expanded.has(currentChapterId)) {
      setExpanded(new Set(expanded).add(currentChapterId));
    }
  }

  const toggle = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const open = (id) => setExpanded((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));

  if (chapters.length === 0)
    return <p className="px-2.5 py-4 text-sm text-muted-foreground">No chapters yet.</p>;
  const renderChapter = (chapter, isPart = false) => {
    const isOpen = expanded.has(chapter.id);
    const isCurrent = chapter.id === currentChapterId;
    // Front and back pages (copyright, contents, index...): a quieter row.
    const quiet = !isPart && isMatter(chapter);
    const listId = `toc-chapter-${chapter.id}`;
    const rowText = cn(
      "flex min-w-0 flex-1 items-start gap-1.5 rounded-md px-1.5 py-2 text-left transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring",
      isPart
        ? "font-serif text-[15px] font-medium leading-snug"
        : quiet
          ? "py-1.5 text-[12.5px] leading-snug"
          : "text-[13.5px] font-medium leading-snug",
      isCurrent || isPart ? "text-foreground" : quiet ? "text-muted-foreground/80 hover:text-foreground" : "text-foreground/75 hover:text-foreground",
    );
    const actions = editor && (
      <RowActions
        addLabel="Add section"
        deleteLabel={isPart ? "Delete part" : "Delete chapter"}
        onAdd={() => {
          open(chapter.id);
          onAddSection(chapter.id);
        }}
        onDelete={() => onDeleteChapter(chapter.id, chapter.title)}
      />
    );
    // A chapter that is a single page: a link to it, not a list of one.
    const only = chapter.sections.length === 1 && chapter.sections[0].children.length === 0 ? chapter.sections[0] : null;
    if (only)
      return (
        <div key={chapter.id} className="group/row flex items-center gap-1">
          <NavLink
            to={`/${bookSlug}/sections/${only.id}`}
            className={({ isActive }) => cn(rowText, "pl-[1.625rem]", isActive && "bg-primary-soft text-primary-soft-foreground")}
          >
            {chapter.number && <span className="tabular-nums">{chapter.number}</span>}
            <span className="min-w-0">{chapter.title}</span>
            {read.has(only.id) && <Check aria-label="Read" className="ml-auto mt-0.5 size-3.5 shrink-0 text-muted-foreground/60" />}
          </NavLink>
          {actions}
        </div>
      );
    return (
      <div key={chapter.id}>
        <div className="group/row flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggle(chapter.id)}
            aria-expanded={isOpen}
            aria-controls={listId}
            className={rowText}
          >
            <ChevronRight
              aria-hidden
              className={cn("mt-px size-3.5 shrink-0 transition-transform duration-150", isPart && "mt-1", isOpen && "rotate-90")}
            />
            {chapter.number && <span className="tabular-nums">{chapter.number}</span>}
            <span className="min-w-0">{chapter.title}</span>
            <ProgressRing {...chapterProgress(chapter, read)} />
          </button>
          {actions}
        </div>
        {isOpen && (
          <ul id={listId} className="mb-2 ml-3.5 mt-0.5 grid gap-0.5 border-l pl-2">
            {chapter.sections.map((section) => (
              <TocSection
                key={section.id}
                section={section}
                bookSlug={bookSlug}
                editor={editor}
                read={read}
                onAddSubsection={onAddSubsection}
                onDeleteSection={onDeleteSection}
              />
            ))}
          </ul>
        )}
      </div>
    );
  };

  // Parts (chapters with role "part") hold the chapters after them.
  return (
    <nav aria-label="Table of contents" className="grid gap-0.5">
      {groupByParts(chapters).map((node) =>
        node.chapters ? (
          <div key={node.id} role="group" aria-label={node.title} className="mt-2 first:mt-0">
            {renderChapter(node, true)}
            {node.chapters.length > 0 && (
              <div className="ml-2 grid gap-0.5 border-l border-border/70 pl-1.5">
                {node.chapters.map((c) => renderChapter(c))}
              </div>
            )}
          </div>
        ) : (
          renderChapter(node)
        ),
      )}
    </nav>
  );
}
