import { test, expect } from "@playwright/test";

// The fixture book (e2e/fixtures/e2e-book), loaded by prepare.mjs.
const BOOK = "The Loony Test Book";

// An editor session, as the loony-auth callback would create it.
async function signInAsEditor(context, email) {
  const { createHash, randomBytes } = await import("node:crypto");
  const pg = (await import("pg")).default;
  const { DATABASE_URL, SCHEMA, BASE_URL } = await import("../env.mjs");
  const db = new pg.Client({ connectionString: DATABASE_URL, options: `-c search_path=${SCHEMA}` });
  await db.connect();
  const token = randomBytes(32).toString("hex");
  const {
    rows: [user],
  } = await db.query("insert into users (auth_subject, email, name, role) values ($1, $2, 'Editor', 'editor') returning id", [randomBytes(8).toString("hex"), email]);
  await db.query("insert into sessions values ($1, $2, now() + interval '1 hour')", [createHash("sha256").update(token).digest("hex"), user.id]);
  await db.end();
  await context.addCookies([{ name: "library_session", value: token, url: BASE_URL }]);
}

test("read a book: library, book, chapter, section, code block, search", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(BOOK) }).first().click();
  await expect(page).toHaveURL(/\/e2e-test-book(\/|$)/);

  // Chapters only, until one is opened.
  const toc = page.getByRole("navigation", { name: "Table of contents" });
  await expect(toc.getByRole("link", { name: /First Program/ })).toHaveCount(0);
  await toc.getByRole("button", { name: /Getting Started/ }).click();
  await toc.getByRole("link", { name: /First Program/ }).click();

  // The section, its code block with a language label and a copy button.
  await expect(page.getByText('print("hello from loony")')).toBeVisible();
  await expect(page.locator(".block-code-lang")).toHaveText(/python/i);
  await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
  await expect(page.locator("pre.block-code")).toHaveCSS("text-align", "left");

  // Math renders with KaTeX - inline and display - and prices stay text.
  const math = page.locator(".reading .katex");
  await expect(math.first()).toBeVisible();
  expect(await math.count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator(".reading .katex-display")).toHaveCount(1);
  await expect(page.locator(".reading .katex-error")).toHaveCount(0);
  await expect(page.getByText(/costs \$5 or \$10/)).toBeVisible();
  // The LaTeX source stays only in KaTeX's hidden MathML annotation, without its $ signs.
  expect(await page.locator(".reading").innerText()).not.toContain("$\\frac");

  // Search this book, open the first result with the keyboard: the matching
  // passage is outlined and the word highlighted.
  const search = page.getByRole("combobox", { name: "Search this book" });
  await search.fill("zanzibarquux");
  const result = page.getByRole("option", { name: /zanzibarquux/ });
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute("aria-selected", "true");
  await expect(result.locator("mark")).toHaveText(/zanzibarquux/i);
  await search.press("Enter");
  await expect(page.locator(".search-target")).toContainText(/rare word zanzibarquux/);
  expect(await page.evaluate(() => CSS.highlights.get("search-match")?.size)).toBeGreaterThan(0);
});

test("library search finds a passage and opens it", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Search books, authors or passages…").fill("zanzibarquux");
  const passage = page.getByRole("link", { name: /Finding Words/ });
  await expect(passage).toBeVisible();
  await passage.click();
  await expect(page.getByText(/rare word zanzibarquux/)).toBeVisible();
});

test("keyboard: j/k move between sections, / searches, t hides the contents, ? lists the keys", async ({ page }) => {
  await page.goto("/e2e-test-book");
  const toc = page.getByRole("navigation", { name: "Table of contents" });
  await expect(toc).toBeVisible();
  // Opening a book shows its title page; into the first section, then type.
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page).toHaveURL(/\/sections\//);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const first = page.url();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(first);
  await page.keyboard.press("k");
  await expect(page).toHaveURL(first);

  await page.keyboard.press("/");
  await expect(page.locator('aside input[aria-label="Search this book"]')).toBeFocused();
  await page.keyboard.press("j"); // typed into the search box, not a shortcut
  await expect(page).toHaveURL(first);
  await page.locator('aside input[aria-label="Search this book"]').blur();

  await page.keyboard.press("t");
  await expect(toc).toBeHidden();
  await page.keyboard.press("t");
  await expect(toc).toBeVisible();

  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
});

test("editors see the book's import health; readers don't get the button", async ({ page, context }) => {
  await page.goto("/e2e-test-book");
  await expect(page.getByRole("navigation", { name: "Table of contents" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Health/ })).toHaveCount(0);

  await signInAsEditor(context, "editor@e2e.test");

  await page.goto("/e2e-test-book");
  await page.getByRole("link", { name: /Health/ }).click();
  await expect(page.getByRole("heading", { name: "Import health" })).toBeVisible();
  await expect(page.getByText(/Last loaded/)).toBeVisible();
  await expect(page.getByText("No errors or warnings.")).toBeVisible();
  await expect(page.getByText("Every image was found.")).toBeVisible();
});

test("drafts: a saved, unpublished change is listed and reopens in the editor", async ({ page, context }) => {
  await signInAsEditor(context, "drafts@e2e.test");
  await page.goto("/drafts");
  await expect(page.getByRole("heading", { name: "Nothing in progress" })).toBeVisible();

  // Save a draft of a section, as the editor's Save does, without publishing it.
  const { chapters } = await (await page.request.get("/api/books/e2e-test-book/toc")).json();
  const section = chapters.flatMap((c) => c.sections)[0];
  const saved = await page.request.put(`/api/sections/${section.id}/draft`, {
    data: { markdown: "A change that isn't published yet." },
  });
  expect(saved.ok()).toBeTruthy();

  await page.goto("/");
  await page.getByRole("link", { name: "Drafts" }).click();
  await expect(page.getByRole("heading", { name: BOOK })).toBeVisible();
  const list = page.getByRole("list", { name: `Sections in progress in ${BOOK}` });
  await expect(list.getByRole("link", { name: new RegExp(section.title) })).toContainText("Unpublished changes");
  await expect(page.getByText(/Last edited just now by you/)).toBeVisible();

  await page.getByRole("link", { name: "Continue editing" }).click();
  await expect(page).toHaveURL(new RegExp(`/sections/${section.id}`));
  await expect(page.getByRole("textbox", { name: "Section Markdown" })).toContainText("A change that isn't published yet.");
});

test("autosave: a pause in typing saves the draft, one history entry per session", async ({ page, context }) => {
  await signInAsEditor(context, "autosave@e2e.test");
  const { chapters } = await (await page.request.get("/api/books/e2e-test-book/toc")).json();
  const section = chapters.flatMap((c) => c.sections)[1];
  const draftOf = async () => (await (await page.request.get(`/api/sections/${section.id}/editor`)).json()).draft_markdown;
  const historyLength = async () =>
    (await (await page.request.get(`/api/sections/${section.id}/revisions`)).json()).revisions.length;
  const before = await historyLength();

  await page.goto(`/e2e-test-book/sections/${section.id}`);
  await page.getByRole("button", { name: "Edit" }).click();
  const editor = page.getByRole("textbox", { name: "Section Markdown" });
  await editor.press("End");
  await editor.pressSequentially(" First pause.");
  await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 });
  await editor.pressSequentially(" Second pause.");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 });
  expect(await draftOf()).toMatch(/First pause\. Second pause\.$/);
  expect(await historyLength()).toBe(before + 1);

  // Save version keeps a version of its own.
  await page.getByRole("button", { name: "Save version" }).click();
  await expect.poll(historyLength).toBe(before + 2);

  // Leaving with Back before the pause is up still saves.
  await editor.pressSequentially(" Then away.");
  await page.goBack();
  await expect.poll(draftOf).toMatch(/Then away\.$/);
});

test("editing workflow: review and publish, discard, split and merge, publish several", async ({ page, context }) => {
  page.on("dialog", (d) => d.accept()); // the confirm() prompts
  await signInAsEditor(context, "workflow@e2e.test");
  const flat = (nodes) => nodes.flatMap((n) => [n, ...flat(n.children || [])]);
  const titles = async () =>
    flat((await (await page.request.get("/api/books/e2e-test-book/toc")).json()).chapters.flatMap((c) => c.sections)).map(
      (s) => s.title,
    );
  const sections = flat((await (await page.request.get("/api/books/e2e-test-book/toc")).json()).chapters.flatMap((c) => c.sections));
  const target = sections.find((s) => s.title.includes("Finding Words"));
  const save = (id, markdown) => page.request.put(`/api/sections/${id}/draft`, { data: { markdown } });

  // Review shows what changes; Publish makes it what readers see.
  await save(target.id, "Search finds the rare word zanzibarquux in this section.\n\n## Second half\n\nThe rest.");
  await page.goto(`/e2e-test-book/sections/${target.id}`);
  await page.getByRole("button", { name: "Review & publish" }).click();
  const review = page.getByRole("dialog", { name: "Review and publish" });
  await expect(review.getByRole("region", { name: "Changes" })).toContainText("Added: ## Second half");
  await review.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(review).toHaveCount(0);
  await expect(page.locator(".section-content")).toContainText("The rest.");
  await expect(page.getByRole("button", { name: "Review & publish" })).toHaveCount(0);

  // Discarding a draft leaves the published text.
  await save(target.id, "Throwaway words.");
  await page.reload();
  await page.getByRole("button", { name: "Review & publish" }).click();
  await review.getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByText(/Draft discarded/)).toBeVisible();
  await expect(page.locator(".section-content")).toContainText("The rest.");

  // Split at the subheading, then merge back, from the outline editor.
  await page.getByRole("button", { name: "Outline" }).click();
  await page.getByRole("button", { name: `More actions for ${target.title}` }).click();
  await page.getByRole("menuitem", { name: "Split at a subheading…" }).click();
  await page.getByRole("dialog", { name: /^Split/ }).getByRole("button", { name: "Second half" }).click();
  await expect.poll(titles).toContain("Second half");
  await page.getByRole("button", { name: "More actions for Second half" }).click();
  await page.getByRole("menuitem", { name: "Merge into the section above" }).click();
  await expect.poll(titles).not.toContain("Second half");
  await page.keyboard.press("Escape");
  await expect(page.locator(".section-content")).toContainText("The rest.");

  // Publish every pending change from the Drafts page at once.
  await save(target.id, "Bulk change.");
  await page.goto("/drafts");
  await page.getByText("Select all").click();
  await page.getByRole("button", { name: /^Publish \d+ sections$/ }).click();
  await expect(page.getByRole("heading", { name: "Nothing in progress" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /You published/ }).first()).toBeVisible();
});

test("reading place: a #b- link flashes its paragraph; a section read to the end is ticked", async ({ page }) => {
  const flat = (nodes) => nodes.flatMap((n) => [n, ...flat(n.children || [])]);
  const { chapters } = await (await page.request.get("/api/books/e2e-test-book/toc")).json();
  const section = flat(chapters.flatMap((c) => c.sections)).find((s) => s.title.includes("Installing"));
  const { blocks } = await (await page.request.get(`/api/sections/${section.id}`)).json();
  const paragraph = blocks.find((b) => b.block_type === "paragraph");

  await page.goto(`/e2e-test-book/sections/${section.id}#b-${paragraph.id.slice(0, 8)}`);
  const target = page.locator(`[data-block="${paragraph.id}"] > *`);
  await expect(target).toHaveClass(/search-target/);
  await expect(target).toBeInViewport();

  // The whole (short) section is on screen: after a moment it counts as read.
  const toc = page.getByRole("navigation", { name: "Table of contents" });
  const chapter = chapters.find((c) => c.id === section.chapter_id);
  const ring = toc.getByRole("button", { name: new RegExp(chapter.title) }).getByRole("img", { name: /of \d+ sections read/ });
  await expect(ring).toBeVisible({ timeout: 5000 });
  await toc.getByRole("button", { name: new RegExp(chapter.title) }).click();
  await expect(toc.getByRole("link", { name: new RegExp(section.title) }).getByLabel("Read")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Progress through this section" })).toHaveAttribute("aria-valuenow", "100");
});

test("cover designer: a template and new words, saved as the book's cover image", async ({ page, context, request }) => {
  await signInAsEditor(context, "covers@e2e.test");
  const { ROOT } = await import("../env.mjs");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const coverDir = path.join(ROOT, "backend", "data", "covers");
  try {
    await page.goto("/cover-designer/e2e-test-book");
    await expect(page.getByRole("heading", { name: "Cover" })).toBeVisible();
    const preview = page.getByRole("img", { name: "Cover preview" });
    await expect(preview).toContainText("The Loony Test Book");

    await page.getByRole("tab", { name: "Words" }).click();
    await page.getByLabel("Title", { exact: true }).fill("Designed in a test");
    await expect(preview).toContainText("Designed in a test");
    await page.getByRole("tab", { name: "Template" }).click();
    const dramatic = page.getByRole("button", { name: /Dramatic & technical/ });
    await dramatic.click();
    await expect(dramatic).toHaveAttribute("aria-pressed", "true");
    await expect(preview).toContainText("Designed in a test"); // a template keeps the words

    await page.getByRole("button", { name: "Save cover" }).click();
    await expect(page.getByText("Cover saved")).toBeVisible();
    await expect(page.getByRole("button", { name: "Saved" })).toBeDisabled();

    // The book now has that image: a 1200 x 1800 PNG.
    const book = await (await request.get("/api/books/e2e-test-book")).json();
    expect(book.cover_image).toMatch(/^e2e-test-book-[0-9a-f]{10}\.png$/);
    const png = await (await request.get(`/covers/${book.cover_image}`)).body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 1800]);

    // Opening it again starts from the saved design.
    await page.reload();
    await page.getByRole("tab", { name: "Words" }).click();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Designed in a test");
  } finally {
    for (const f of await fs.readdir(coverDir).catch(() => []))
      if (f.startsWith("e2e-test-book")) await fs.rm(path.join(coverDir, f));
  }
});

test("title page: the cover, a way in past the front pages, and back to where you were", async ({ page }) => {
  await page.goto("/e2e-test-book");
  await expect(page.getByRole("heading", { level: 1, name: BOOK })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contents" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue reading" })).toHaveCount(0);

  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page).toHaveURL(/\/sections\//);
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const there = page.url();
  const title = await page.getByRole("heading", { level: 1 }).textContent();

  // The cover in the sidebar leads back to the title page, which offers the way back.
  await page.getByRole("link", { name: new RegExp(BOOK) }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: BOOK })).toBeVisible();
  await expect(page.getByText(`You were at ${title.trim()}`)).toBeVisible();
  await page.getByRole("link", { name: "Continue reading" }).click();
  await expect(page).toHaveURL(there);
});

test("word lookup: a word finds its meaning in any glossary, and opens that glossary filtered", async ({ page }) => {
  const pg = (await import("pg")).default;
  const { DATABASE_URL, SCHEMA } = await import("../env.mjs");
  const db = new pg.Client({ connectionString: DATABASE_URL, options: `-c search_path=${SCHEMA}` });
  await db.connect();
  const {
    rows: [{ id }],
  } = await db.query("select id from books where slug = 'e2e-test-book'");
  // A book without terms has no glossary link.
  await page.goto("/e2e-test-book");
  await expect(page.getByRole("navigation", { name: "Table of contents" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abbreviations" })).toHaveCount(0);
  await db.query("insert into glossary_terms (book_id, term, expansion) values ($1, 'अरन्य', 'Noun. forest.'), ($1, 'forestry', 'हाग्रामा दानाय')", [id]);
  try {
    await page.goto("/");
    await page.getByRole("link", { name: "Word lookup" }).click();
    await page.getByLabel("Word to look up").fill("forest");
    await expect(page).toHaveURL(/\/lookup\?q=forest/);
    const results = page.getByRole("region", { name: BOOK });
    await expect(results.getByRole("term").first()).toHaveText("अरन्य"); // the meaning "forest" beats "forestry"
    await expect(results.getByRole("definition").first()).toHaveText("Noun. forest.");

    await results.getByRole("link", { name: BOOK }).click();
    await expect(page.getByLabel(/^Filter/)).toHaveValue("forest");
    await expect(page.getByRole("link", { name: "Abbreviations" })).toBeVisible();
  } finally {
    await db.query("delete from glossary_terms where book_id = $1", [id]);
    await db.end();
  }
});

test("glossary: a page of terms at a time, filtered on the server", async ({ page }) => {
  const pg = (await import("pg")).default;
  const { DATABASE_URL, SCHEMA } = await import("../env.mjs");
  const db = new pg.Client({ connectionString: DATABASE_URL, options: `-c search_path=${SCHEMA}` });
  await db.connect();
  const {
    rows: [{ id }],
  } = await db.query("select id from books where slug = 'e2e-test-book'");
  await db.query(
    "insert into glossary_terms (book_id, term, expansion) select $1, 'term ' || lpad(n::text, 3, '0'), 'meaning ' || n from generate_series(1, 120) n",
    [id],
  );
  try {
    await page.goto("/e2e-test-book/glossary");
    const terms = page.locator("dl dt");
    await expect(terms).toHaveCount(100);
    await expect(page.getByText("100 of 120 shown")).toBeVisible();
    await page.getByRole("button", { name: "Show 20 more" }).click();
    await expect(terms).toHaveCount(120);
    await expect(page.getByRole("button", { name: /more/ })).toHaveCount(0);

    await page.getByLabel(/^Filter/).fill("term 11");
    await expect(page).toHaveURL(/glossary\?q=term\+11/);
    await expect(terms).toHaveCount(10); // term 110 to term 119
    await expect(terms.first()).toHaveText("term 110");
    await expect(page.getByText("10 of 120 terms match.")).toBeVisible();
  } finally {
    await db.query("delete from glossary_terms where book_id = $1", [id]);
    await db.end();
  }
});

test("the library page doesn't download the reading page's code; a section does", async ({ page }) => {
  const scripts = [];
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()));
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(BOOK) }).first()).toBeVisible();
  expect(scripts.some((u) => /\/(SectionPage|Blocks)-/.test(u))).toBe(false);

  await page.goto("/e2e-test-book");
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page).toHaveURL(/\/sections\//);
  await expect(page.locator(".section-content")).toBeVisible();
  expect(scripts.some((u) => /\/SectionPage-/.test(u))).toBe(true);
});
