import { AccountProvider } from "./components/Account";
import { PreferencesProvider } from "./components/Preferences";
import { TooltipProvider } from "./components/ui/tooltip";
import { Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Library from "./components/Library";
import Home from "./components/Home";
import ReadingSkeleton from "./components/common/ReadingSkeleton";
import { lazyPart } from "./lib/lazy";

// The library, a book's layout and its title page come with the first
// download; everything else (reading pages with their math, code and
// Markdown renderers, editors' pages, print, lookup) downloads when first
// opened.
const SectionPage = lazyPart(() => import("./components/SectionPage"));
const GlossaryPage = lazyPart(() => import("./components/GlossaryPage"));
const ImportHealth = lazyPart(() => import("./components/ImportHealth"));
const ChapterPrint = lazyPart(() => import("./components/ChapterPrint"));
const AuthorPage = lazyPart(() => import("./components/AuthorPage"));
const Drafts = lazyPart(() => import("./components/Drafts"));
const WordLookup = lazyPart(() => import("./components/WordLookup"));
const CoverDesigner = lazyPart(() => import("./components/CoverDesigner"));

// A page of its own, while its code downloads: nothing (it's quick, and a
// flash of skeleton would be worse). Inside a book: the reading skeleton,
// with the sidebar already there.
const page = (element) => <Suspense fallback={null}>{element}</Suspense>;
const inBook = (element) => <Suspense fallback={<ReadingSkeleton />}>{element}</Suspense>;

export default function App() {
  return (
    <PreferencesProvider>
      <AccountProvider>
        <TooltipProvider>
          <Routes>
            <Route path="/authors/:authorId" element={page(<AuthorPage />)} />
            <Route path="/:bookSlug/print/:chapterId" element={page(<ChapterPrint />)} />
            <Route path="/" element={<Library />} />
            {/* Static, so it wins over /:bookSlug. */}
            <Route path="/drafts" element={page(<Drafts />)} />
            <Route path="/lookup" element={page(<WordLookup />)} />
            <Route path="/cover-designer/:bookSlug" element={page(<CoverDesigner />)} />
            <Route path="/:bookSlug" element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="sections/:id" element={inBook(<SectionPage />)} />
              <Route path="glossary" element={inBook(<GlossaryPage />)} />
              <Route path="health" element={inBook(<ImportHealth />)} />
            </Route>
          </Routes>
        </TooltipProvider>
      </AccountProvider>
    </PreferencesProvider>
  );
}
