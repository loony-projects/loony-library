import { useEffect, useRef, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

// A "copy link" button in the margin beside whichever paragraph, code
// block, figure... the pointer is over. The link ends in #b- and the first
// 8 characters of the block's id (SectionPage scrolls to and flashes it).
// Editing and republishing a section gives its blocks new ids, so such
// links then open the section at the top.
export default function BlockLink() {
  const [target, setTarget] = useState(null); // { id, top }
  const [copied, setCopied] = useState(false);
  const button = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const root = document.querySelector(".section-content");
    const article = root?.closest("article");
    if (!root || !article) return undefined;
    const onOver = (e) => {
      const el = e.target.closest?.("[data-block] > *");
      if (!el || !root.contains(el)) return;
      const id = el.parentElement.dataset.block;
      const top = el.getBoundingClientRect().top - article.getBoundingClientRect().top;
      setTarget((t) => (t?.id === id && t.top === top ? t : { id, top }));
      setCopied(false);
    };
    const onLeave = (e) => {
      if (!button.current?.contains(e.relatedTarget)) setTarget(null);
    };
    root.addEventListener("mouseover", onOver);
    root.addEventListener("mouseleave", onLeave);
    return () => {
      root.removeEventListener("mouseover", onOver);
      root.removeEventListener("mouseleave", onLeave);
      clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    const url = `${location.origin}${location.pathname}#b-${target.id.slice(0, 8)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copy this link:", url);
    }
    // The address bar shows it too, without jumping (no router navigation).
    history.replaceState(history.state, "", `#b-${target.id.slice(0, 8)}`);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  if (!target) return null;
  const Icon = copied ? Check : Link2;
  return (
    <button
      ref={button}
      type="button"
      onClick={copy}
      onMouseLeave={() => setTarget(null)}
      aria-label={copied ? "Link copied" : "Copy link to this paragraph"}
      title={copied ? "Link copied" : "Copy link to this paragraph"}
      style={{ top: target.top }}
      className={cn(
        "no-print absolute -left-10 hidden size-8 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring outline-none md:flex",
        copied && "text-success",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}
