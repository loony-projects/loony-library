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
