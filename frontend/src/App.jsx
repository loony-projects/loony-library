import { AccountProvider } from "./components/Account";
import { PreferencesProvider } from "./components/Preferences";
import { TooltipProvider } from "./components/ui/tooltip";
import AuthorPage from "./components/AuthorPage";
import ChapterPrint from "./components/ChapterPrint";
import Drafts from "./components/Drafts";
import WordLookup from "./components/WordLookup";
import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Library from "./components/Library";
import Home from "./components/Home";
import SectionPage from "./components/SectionPage";
import GlossaryPage from "./components/GlossaryPage";
import ImportHealth from "./components/ImportHealth";

// Editors only, with its own fonts: loaded when opened.
const CoverDesigner = lazy(() => import("./components/CoverDesigner"));

export default function App() {
  return (
    <PreferencesProvider>
      <AccountProvider>
        <TooltipProvider>
          <Routes>
            <Route path="/authors/:authorId" element={<AuthorPage />} />
            <Route path="/:bookSlug/print/:chapterId" element={<ChapterPrint />} />
            <Route path="/" element={<Library />} />
            {/* Static, so it wins over /:bookSlug. */}
            <Route path="/drafts" element={<Drafts />} />
            <Route path="/lookup" element={<WordLookup />} />
            <Route
              path="/cover-designer/:bookSlug"
              element={
                <Suspense fallback={null}>
                  <CoverDesigner />
                </Suspense>
              }
            />
            <Route path="/:bookSlug" element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="sections/:id" element={<SectionPage />} />
              <Route path="glossary" element={<GlossaryPage />} />
              <Route path="health" element={<ImportHealth />} />
            </Route>
          </Routes>
        </TooltipProvider>
      </AccountProvider>
    </PreferencesProvider>
  );
}
