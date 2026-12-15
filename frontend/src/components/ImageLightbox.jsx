import { useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// A diagram or figure enlarged over the page. It fits the window; clicking it
// switches to its actual size (scrollable), for dense diagrams.
export default function ImageLightbox({ image, onClose }) {
  const [actualSize, setActualSize] = useState(false);
  // The image in the text it was opened from: focus goes back to it on close.
  const opener = useRef(null);
  useEffect(() => {
    if (image) opener.current = image.element ?? null;
  }, [image]);
  return (
    <Dialog
      open={Boolean(image)}
      onOpenChange={(open) => {
        if (!open) {
          setActualSize(false);
          onClose();
        }
      }}
    >
      <DialogContent
        className="w-max max-w-[calc(100vw-2rem)] gap-3 px-3 pb-3 pt-11 sm:px-3 sm:pb-3 sm:pt-11"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          opener.current?.focus({ preventScroll: true });
        }}
      >
        <DialogTitle className="sr-only">{image?.alt || image?.caption || "Image"}</DialogTitle>
        <DialogPrimitive.Description className="sr-only">
          {actualSize ? "Actual size. Click the image to fit it to the window." : "Click the image to see it at its actual size."}
        </DialogPrimitive.Description>
        {image && (
          <div className={cn("max-h-[calc(100dvh-9rem)] max-w-[calc(100vw-3.5rem)]", actualSize ? "overflow-auto" : "overflow-hidden")}>
            <img
              src={image.src}
              alt={image.alt}
              onClick={() => setActualSize((v) => !v)}
              className={cn(
                "mx-auto block rounded-md bg-white",
                actualSize
                  ? "max-w-none cursor-zoom-out"
                  : "max-h-[calc(100dvh-9rem)] max-w-[calc(100vw-3.5rem)] cursor-zoom-in object-contain",
              )}
            />
          </div>
        )}
        {image?.caption && <p className="px-1 text-center text-sm text-muted-foreground">{image.caption}</p>}
      </DialogContent>
    </Dialog>
  );
}
