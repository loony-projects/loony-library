// Every section of a book's table of contents in reading order
// (depth-first), as the previous/next cards and the j/k shortcuts use it.
export function sectionsInOrder(toc) {
  const sections = [];
  const walk = (nodes) => {
    for (const n of nodes) {
      sections.push(n);
      walk(n.children || []);
    }
  };
  for (const c of toc?.chapters || []) walk(c.sections);
  return sections;
}

// The chapter (from the table of contents) a section belongs to, or null.
export function chapterOfSection(toc, sectionId) {
  const section = sectionsInOrder(toc).find((s) => s.id === sectionId);
  return section ? (toc.chapters.find((c) => c.id === section.chapter_id) ?? null) : null;
}

// Books in parts store each part as a chapter with role "part"; the
// chapters after it belong to it, up to the next part or anything that
// isn't body text (appendices, back matter). groupByParts nests them:
// a part gets `chapters`; chapters outside any part stay at the top level.
const IN_A_PART = new Set([null, undefined, "chapter", "introduction", "conclusion"]);
export function groupByParts(chapters) {
  const out = [];
  let part = null;
  for (const c of chapters) {
    if (c.role === "part") {
      part = { ...c, chapters: [] };
      out.push(part);
    } else if (part && IN_A_PART.has(c.role)) {
      part.chapters.push(c);
    } else {
      part = null;
      out.push(c);
    }
  }
  return out;
}

// The part (a chapter with role "part") a chapter belongs to, or null.
export function partOfChapter(toc, chapterId) {
  for (const node of groupByParts(toc?.chapters || []))
    if (node.chapters?.some((c) => c.id === chapterId)) return node;
  return null;
}

// Chapters that frame the book rather than being read through: shown quieter
// in the contents, and skipped by "Start reading". Prefaces, introductions
// and appendices are reading, so they're not here.
const MATTER = new Set([
  "front_matter", "cover", "half_title", "title_page", "copyright", "dedication", "epigraph", "toc", "acknowledgments",
  "back_matter", "notes", "bibliography", "index", "about_author", "also_by", "symbols",
]);
export const isMatter = (chapter) => MATTER.has(chapter?.role);

const OPENING_ROLES = new Set(["foreword", "preface", "prologue", "introduction"]);
const OPENING_TITLE = /^(?:foreword|preface|prologue|introduction)\b/i;
const MAIN_ROLES = new Set([null, undefined, "chapter", "interlude", "introduction"]);

// Where "Start reading" goes: the preface or introduction if the book has
// one (as its own chapter, or a page inside the front matter), else the
// first chapter - past cover, copyright and contents pages. Falls back to
// the very first section.
export function startSection(toc) {
  const chapters = toc?.chapters || [];
  const opening = chapters.find((c) => OPENING_ROLES.has(c.role) && c.sections.length);
  if (opening) return opening.sections[0];
  for (const c of chapters.filter(isMatter)) {
    const s = sectionsInOrder({ chapters: [c] }).find((x) => OPENING_TITLE.test(x.title));
    if (s) return s;
  }
  const main = chapters.find((c) => MAIN_ROLES.has(c.role) && c.sections.length);
  return main?.sections[0] ?? sectionsInOrder(toc)[0] ?? null;
}
