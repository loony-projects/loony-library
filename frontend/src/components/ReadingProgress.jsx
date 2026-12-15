import { createPortal } from "react-dom";

// A thin bar along the bottom of the book's header: how far through the
// section's text the reader is. Layout renders the slot it goes in.
export default function ReadingProgress({ value }) {
  const slot = document.getElementById("reading-progress");
  if (!slot) return null;
  return createPortal(
    <div
      role="progressbar"
      aria-label="Progress through this section"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="h-0.5 origin-left bg-primary/70 transition-transform duration-150 ease-out"
      style={{ transform: `scaleX(${value})` }}
    />,
    slot,
  );
}
