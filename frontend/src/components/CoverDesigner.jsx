import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, ImagePlus, Loader2, RotateCcw } from "lucide-react";
// The cover faces; Geist and Noto Serif Devanagari come with the app.
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/cinzel";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/noto-sans-devanagari";
import { api } from "../api";
import { useAccount } from "./Account";
import Navbar from "./common/Navbar";
import { EmptyState, ErrorState, InlineMessage } from "./common/States";
import {
  BORDERS,
  FONTS,
  MAX_IMAGE_CHARS,
  MOTIFS,
  PALETTES,
  PRESETS,
  applyPreset,
  autoDesign,
  cleanDesign,
  coverHtml,
  fitCover,
  fontFamilies,
  palette,
  COVER_HEIGHT,
  COVER_WIDTH,
} from "@/lib/coverDesign";
import { coverPng, shrinkImage } from "@/lib/coverRaster";
import { langAttr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

// A pressed/unpressed option card.
function Choice({ active, onClick, children, className }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-2 text-left text-sm outline-none transition-colors hover:border-foreground/30 focus-visible:ring-[3px] focus-visible:ring-ring",
        active && "border-primary bg-primary/5 ring-1 ring-primary",
        className,
      )}
    >
      {children}
    </button>
  );
}

// The cover at its real size (400 x 600), scaled to the space it has.
function Preview({ design, coverRef, lang }) {
  const box = useRef(null);
  const [scale, setScale] = useState(1);
  const html = useMemo(() => coverHtml(design), [design]);

  useLayoutEffect(() => {
    const el = box.current;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / COVER_WIDTH)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the title once laid out, and again whenever a font arrives.
  useLayoutEffect(() => {
    const el = coverRef.current;
    if (!el) return;
    let live = true;
    const fit = () => live && fitCover(el);
    fit();
    document.fonts.ready.then(fit);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      live = false;
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [html, coverRef]);

  return (
    <div ref={box} className="w-full max-w-[400px]">
      <div className="relative overflow-hidden rounded-[3px_7px_7px_3px] shadow-book" style={{ width: COVER_WIDTH * scale, height: COVER_HEIGHT * scale }}>
        <div
          ref={coverRef}
          lang={lang}
          role="img"
          aria-label="Cover preview"
          style={{ width: COVER_WIDTH, height: COVER_HEIGHT, transform: `scale(${scale})`, transformOrigin: "0 0" }}
          // coverHtml escapes every piece of text and checks every value.
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-[8%] bg-[linear-gradient(90deg,rgb(0_0_0/0.22),rgb(255_255_255/0.12)_45%,rgb(0_0_0/0.06)_70%,transparent)]"
        />
      </div>
    </div>
  );
}

function TextFields({ design, set }) {
  const text = (key, label, props = {}) => (
    <Field label={label} htmlFor={`cover-${key}`} hint={props.hint}>
      {props.rows ? (
        <Textarea id={`cover-${key}`} rows={props.rows} value={design[key]} onChange={(e) => set({ [key]: e.target.value })} />
      ) : (
        <Input id={`cover-${key}`} value={design[key]} onChange={(e) => set({ [key]: e.target.value })} />
      )}
    </Field>
  );
  return (
    <div className="grid gap-5">
      {text("tag", "Top line", { hint: "Series, class or category" })}
      {text("title", "Title", { rows: 2, hint: "A new line here breaks the title on the cover" })}
      {text("subtitle", "Subtitle", { rows: 2 })}
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        {text("authorPrefix", "Before the author")}
        {text("author", "Author")}
      </div>
      <Field label="Quote or note" htmlFor="cover-blurb">
        <Textarea id="cover-blurb" rows={2} value={design.blurb} onChange={(e) => set({ blurb: e.target.value })} />
        <Select value={design.blurbPos} onValueChange={(blurbPos) => set({ blurbPos })}>
          <SelectTrigger aria-label="Where the quote goes" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="top">At the top</SelectItem>
            <SelectItem value="bottom">Above the author</SelectItem>
            <SelectItem value="hidden">Not shown</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      {text("imprint", "Edition, publisher, year")}
    </div>
  );
}

function StyleFields({ design, set, setError }) {
  const fileRef = useRef(null);
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const image = await shrinkImage(file);
      if (image.length > MAX_IMAGE_CHARS) throw new Error("That picture is too large, even made smaller.");
      set({ image, motif: "image", artScale: 100, artOpacity: 100 });
    } catch (err) {
      setError(err.message || "That picture couldn’t be read.");
    }
  }
  const colour = (key, label) => (
    <label className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[13px]">
      <input type="color" value={design[key]} onChange={(e) => set({ [key]: e.target.value })} className="size-6 cursor-pointer rounded border-0 bg-transparent p-0" />
      <span className="grid">
        {label}
        <span className="font-mono text-[11px] uppercase text-muted-foreground">{design[key]}</span>
      </span>
    </label>
  );
  return (
    <div className="grid gap-7">
      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-sm font-medium">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(FONTS).map(([id, f]) => (
            <Choice key={id} active={design.font === id} onClick={() => set({ font: id })}>
              <span className="block font-medium">{f.label}</span>
              <span className="block text-[12px] text-muted-foreground">{f.hint}</span>
            </Choice>
          ))}
        </div>
        <label className="mt-1 flex items-center gap-2.5 text-sm">
          <Switch checked={design.upper} onCheckedChange={(upper) => set({ upper })} />
          Title in capitals
        </label>
      </fieldset>

      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-sm font-medium">Colours</legend>
        <div className="flex flex-wrap gap-2">
          {PALETTES.map((p) => (
            <Choice
              key={p.id}
              active={design.bg === p.bg && design.ink === p.ink && design.accent === p.accent}
              onClick={() => set({ bg: p.bg, ink: p.ink, accent: p.accent })}
              className="flex items-center gap-1.5 px-2 py-1 text-[12px]"
            >
              <span className="size-3.5 rounded-full border" style={{ background: p.bg }} />
              <span className="size-3.5 rounded-full" style={{ background: p.accent }} />
              {p.name}
            </Choice>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {colour("bg", "Background")}
          {colour("ink", "Text")}
          {colour("accent", "Accent")}
        </div>
      </fieldset>

      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 text-sm font-medium">Artwork</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Object.entries(MOTIFS).map(([id, label]) => (
            <Choice key={id} active={design.motif === id} onClick={() => set({ motif: id })} className="text-center">
              {label}
            </Choice>
          ))}
          {design.image && (
            <Choice active={design.motif === "image"} onClick={() => set({ motif: "image" })} className="text-center">
              Your picture
            </Choice>
          )}
          <Button type="button" variant="outline" className="h-auto border-dashed py-2" onClick={() => fileRef.current?.click()}>
            <ImagePlus /> Picture
          </Button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={upload} />
        </div>
        <div className="grid gap-4 rounded-lg border p-3">
          {[
            ["artScale", "Size", 40, 180],
            ["artOpacity", "Strength", 10, 100],
          ].map(([key, label, min, max]) => (
            <div key={key} className="grid gap-2">
              <div className="flex justify-between text-[13px]">
                <Label>{label}</Label>
                <span className="tabular-nums text-muted-foreground">{design[key]}%</span>
              </div>
              <Slider aria-label={`Artwork ${label.toLowerCase()}`} min={min} max={max} step={1} value={[design[key]]} onValueChange={([v]) => set({ [key]: v })} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Frame">
          <Select value={design.border} onValueChange={(border) => set({ border })}>
            <SelectTrigger aria-label="Frame">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(BORDERS).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Alignment">
          <Select value={design.align} onValueChange={(align) => set({ align })}>
            <SelectTrigger aria-label="Alignment">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="center">Centred</SelectItem>
              <SelectItem value="left">Left</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
    </div>
  );
}

function Designer({ book, initial }) {
  const coverRef = useRef(null);
  const [design, setDesign] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [coverImage, setCoverImage] = useState(book.cover_image);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const set = (patch) => {
    setNotice("");
    setDesign((d) => cleanDesign({ ...d, ...patch }));
  };
  const dirty = JSON.stringify(design) !== JSON.stringify(saved) || !coverImage;

  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await document.fonts.ready;
      fitCover(coverRef.current);
      const png = await coverPng(coverRef.current.querySelector("[data-cover]"), fontFamilies(design));
      const form = new FormData();
      form.append("design", JSON.stringify(design));
      form.append("cover", png, `${book.slug}.png`);
      const res = await api.saveCover(book.slug, form);
      setCoverImage(res.cover_image);
      setSaved(design);
      setNotice("Cover saved. The library shows it now.");
    } catch (e) {
      setError(e.message || "The cover couldn’t be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      <div className="order-2 lg:order-1">
        <Tabs defaultValue="template">
          <TabsList>
            <TabsTrigger value="template">Template</TabsTrigger>
            <TabsTrigger value="text">Words</TabsTrigger>
            <TabsTrigger value="style">Style & art</TabsTrigger>
          </TabsList>
          <TabsContent value="template" className="grid gap-2.5 pt-5">
            {PRESETS.map((p) => (
              <Choice key={p.id} active={design.preset === p.id} onClick={() => setDesign((d) => applyPreset(d, p.id))} className="flex items-center justify-between gap-3 p-3">
                <span>
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{p.desc}</span>
                </span>
                <span className="flex shrink-0 -space-x-1.5" aria-hidden>
                  <span className="size-4 rounded-full border" style={{ background: palette(p.palette).bg }} />
                  <span className="size-4 rounded-full border" style={{ background: palette(p.palette).accent }} />
                </span>
              </Choice>
            ))}
            <p className="mt-2 text-[13px] text-muted-foreground">A template changes the look and keeps the words.</p>
          </TabsContent>
          <TabsContent value="text" className="pt-5">
            <TextFields design={design} set={set} />
          </TabsContent>
          <TabsContent value="style" className="pt-5">
            <StyleFields design={design} set={set} setError={setError} />
          </TabsContent>
        </Tabs>
      </div>

      <div className="order-1 grid content-start justify-items-center gap-4 lg:sticky lg:top-20 lg:order-2">
        <Preview design={design} coverRef={coverRef} lang={langAttr(book.language)} />
        <div className="flex w-full max-w-[400px] flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => set(autoDesign(book))} className="text-muted-foreground">
            <RotateCcw /> Automatic design
          </Button>
          <Button type="button" onClick={save} disabled={busy || !dirty}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />} {dirty ? "Save cover" : "Saved"}
          </Button>
        </div>
        <div className="grid w-full max-w-[400px] gap-2 empty:hidden" aria-live="polite">
          {notice && <InlineMessage>{notice}</InlineMessage>}
          {error && <InlineMessage tone="error">{error}</InlineMessage>}
        </div>
      </div>
    </div>
  );
}

// An editor's cover designer: genre templates, colours, artwork and the
// book's own words, saved as the book's cover image (and its design, to come
// back to). Books get an automatic design when deployed (./loony covers).
export default function CoverDesigner() {
  const { bookSlug } = useParams();
  const { editor, ready } = useAccount();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!editor) return;
    let live = true;
    api
      .coverDesign(bookSlug)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [editor, bookSlug]);

  let body;
  if (!ready) body = null;
  else if (!editor) body = <EmptyState title="For editors" description="Sign in with an editor account to design book covers." />;
  else if (error) body = <ErrorState title="The cover designer couldn’t load" message={error} />;
  else if (!data) body = <Skeleton className="h-[600px] rounded-xl" />;
  else body = <Designer key={bookSlug} book={data.book} initial={data.design ? cleanDesign(data.design) : autoDesign(data.book)} />;

  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-8 sm:px-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
          <Link to={`/${bookSlug}`}>
            <ArrowLeft /> Back to the book
          </Link>
        </Button>
        <header className="mb-8 mt-6">
          <h1 className="font-serif text-4xl font-medium tracking-tight">Cover</h1>
          {data && (
            <p lang={langAttr(data.book.language)} className="mt-2 text-[15px] text-muted-foreground">
              {data.book.title}
            </p>
          )}
        </header>
        {body}
      </main>
    </div>
  );
}
