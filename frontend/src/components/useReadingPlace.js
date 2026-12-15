import { useEffect, useState } from "react";
import { holdInView } from "@/lib/jump";
import { markRead, noteVisit, savedPosition, savePosition } from "@/lib/readingState";

const HEADER = 56; // the sticky header's height (Layout: h-14)
const blocksIn = (root) => [...root.querySelectorAll("[data-block]")].map((w) => w.firstElementChild).filter(Boolean);

// Where the reader is in a section, remembered per device (readingState.js):
// - reopening a section goes back to the block that was at the top, unless
//   the page was opened at a particular place (`restore` false: a #link or
//   a search match) or the section was read to the end last time;
// - reaching the end of the text marks the section read;
// - opening it notes it as the book's last-visited section;
// - returns how far through the text the reader is (0..1), for the bar.
export default function useReadingPlace({ bookSlug, sectionId, ready, restore }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (ready) noteVisit(bookSlug, sectionId);
  }, [ready, bookSlug, sectionId]);

  useEffect(() => {
    if (!ready || !restore) return undefined;
    const saved = savedPosition(sectionId);
    const root = document.querySelector(".section-content");
    const el = saved && root?.querySelector(`[data-block="${CSS.escape(saved.block)}"]`)?.firstElementChild;
    return el ? holdInView(el, { offset: saved.offset }) : undefined;
    // Also after closing the editor (ready again): back to the same place.
  }, [ready, restore, sectionId]);

  useEffect(() => {
    if (!ready) return undefined;
    const root = document.querySelector(".section-content");
    if (!root) return undefined;
    let timer = null;
    const measure = () => {
      timer = null;
      const box = root.getBoundingClientRect();
      const visible = window.innerHeight - HEADER;
      const scrollable = box.height - visible;
      const atEnd = box.bottom <= window.innerHeight + 24;
      setProgress(scrollable <= 0 ? 1 : Math.min(1, Math.max(0, (HEADER - box.top) / scrollable)));
      if (atEnd) {
        markRead(bookSlug, sectionId);
        savePosition(sectionId, null); // read: next time, start at the top
        return;
      }
      const top = blocksIn(root).find((b) => b.getBoundingClientRect().bottom > HEADER);
      const nearTop = box.top > HEADER - 80;
      savePosition(
        sectionId,
        top && !nearTop ? { block: top.parentElement.dataset.block, offset: top.getBoundingClientRect().top } : null,
      );
    };
    const onScroll = () => {
      if (!timer) timer = setTimeout(measure, 250);
    };
    // A short section is read as soon as it's on screen, but only once the
    // reader has had a moment with it.
    const first = setTimeout(measure, 1500);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(first);
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [ready, bookSlug, sectionId]);

  return progress;
}
