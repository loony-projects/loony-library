import { useEffect, useState } from "react";
import { TableOfContents } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";
import { goToHeading } from "@/lib/headings";

// "On this page": the subheadings of the section being read, as links that
// jump to them. Shown beside the text when the window is wide enough
// (OnThisPageAside) and otherwise as a menu in the section's toolbar
// (OnThisPageMenu). Hidden for sections with fewer than MIN_HEADINGS.

const MIN_HEADINGS = 2;

// Distance from the top of the window at which a heading counts as reached:
// below the sticky header, with some room to spare.
const REACHED_PX = 120;

// The anchor of the last heading scrolled past, or null above the first.
function useActiveHeading(headings) {
  const [active, setActive] = useState(null);
  useEffect(() => {
    if (headings.length < MIN_HEADINGS) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = null;
      for (const h of headings) {
        const el = document.getElementById(h.anchor);
        if (el && el.getBoundingClientRect().top <= REACHED_PX) current = h.anchor;
        else if (el) break;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings]);
  return active;
}

// Beside the text, in the margin right of the reading column; sticks below
// the header while the section scrolls. Only on windows wide enough for it
// not to crowd the text (see the matching breakpoint in OnThisPageMenu).
export function OnThisPageAside({ headings, lang }) {
  const active = useActiveHeading(headings);
  if (headings.length < MIN_HEADINGS) return null;
  return (
    <aside className="no-print absolute inset-y-0 left-full ml-12 hidden w-52 min-[1500px]:block">
      <nav aria-labelledby="on-this-page" className="sticky top-24 max-h-[calc(100dvh-8rem)] overflow-y-auto scrollbar-thin">
        <h2 id="on-this-page" className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          On this page
        </h2>
        <ul lang={lang} className="grid gap-0.5 border-l text-[13px] leading-snug">
          {headings.map((h) => (
            <li key={h.id}>
              <a
                href={`#${encodeURIComponent(h.anchor)}`}
                onClick={(e) => {
                  e.preventDefault();
                  goToHeading(h.anchor);
                }}
                aria-current={active === h.anchor ? "location" : undefined}
                className={cn(
                  "-ml-px block border-l-2 border-transparent py-1 pl-3 text-muted-foreground transition-colors hover:text-foreground",
                  active === h.anchor && "border-primary font-medium text-foreground",
                )}
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}

// The same list as a toolbar menu, for windows too narrow for the aside.
export function OnThisPageMenu({ headings, lang }) {
  if (headings.length < MIN_HEADINGS) return null;
  return (
    <DropdownMenu>
      <Tooltip content="On this page">
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="On this page"
            className="text-muted-foreground hover:text-foreground min-[1500px]:hidden"
          >
            <TableOfContents />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent
        align="end"
        className="max-h-[70dvh] w-72 overflow-y-auto"
        // Focus going back to the button would scroll the page back to it.
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DropdownMenuLabel>On this page</DropdownMenuLabel>
        {headings.map((h) => (
          <DropdownMenuItem key={h.id} lang={lang} onSelect={() => goToHeading(h.anchor)}>
            {h.text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
