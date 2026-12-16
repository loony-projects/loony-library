// The API's origin. Empty means the same origin as the page. Unset: the dev
// backend under `npm run dev`, and the same origin in a build - the backend
// serves the build itself (https://books.lovegood.in). Set it only to point
// at an API elsewhere (the Docker image does).
export const API_URL =
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:4000" : "");

async function get(path) {
  const res = await fetch(`${API_URL}${path}`, { credentials: "include" });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Request failed (${res.status})`);
  }
  return res.json();
}

async function send(method, path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Request failed (${res.status})`);
  }
  return res.json();
}

const put = (path, body) => send("PUT", path, body);
const post = (path, body) => send("POST", path, body);

async function del(path) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Request failed (${res.status})`);
  }
}

const postForm = (path, formData) => sendForm("POST", path, formData);

async function sendForm(method, path, formData) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    body: formData,
    credentials: "include",
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Request failed (${res.status})`);
  }
  return res.json();
}

// A section's draft. Returns { revision_id }, the history entry written;
// pass it back as replaceRevision to update that entry instead (autosave).
// keepalive lets a last save finish while the page unloads (bodies up to
// 64 KB; past that the browser drops it, and beforeunload warned instead).
async function saveDraft(sectionId, markdown, { replaceRevision = null, keepalive = false } = {}) {
  const res = await fetch(`${API_URL}/api/sections/${sectionId}/draft`, {
    credentials: "include",
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdown, replace_revision: replaceRevision }),
    keepalive,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  saveDraft,
  get,
  post,
  put,
  patch: (path, body) => send("PATCH", path, body),
  del,
  postForm,
  download: async (slug, format) => {
    const res = await fetch(
      `${API_URL}/api/books/${slug}/export?format=${format}`,
      { credentials: "include" },
    );
    if (!res.ok) throw new Error("Export failed");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  books: () => get("/api/discover"),
  // Editors: unpublished books and unpublished changes (Drafts.jsx).
  drafts: () => get("/api/drafts"),
  book: (slug) => get(`/api/books/${slug}`),
  createBook: ({
    title,
    author,
    publisher,
    isbn,
    edition,
    published_year,
    price,
    category_id,
    coverFile,
  }) => {
    const form = new FormData();
    form.append("title", title);
    for (const [key, value] of Object.entries({
      author,
      publisher,
      isbn,
      edition,
      published_year,
      price,
      category_id,
    })) {
      if (value) form.append(key, value);
    }
    if (coverFile) form.append("cover", coverFile);
    return postForm("/api/books", form);
  },
  categories: () => get("/api/categories"),
  createCategory: ({ name, parent_id }) => post("/api/categories", { name, parent_id }),
  toc: (slug) => get(`/api/books/${slug}/toc`),
  createChapter: (bookSlug, { title, number }) =>
    post(`/api/books/${bookSlug}/chapters`, { title, number }),
  deleteChapter: (id) => del(`/api/chapters/${id}`),
  section: (id) => get(`/api/sections/${id}`),
  createSection: ({ chapterId, parentId, title, markdown }) =>
    post("/api/sections", {
      chapter_id: chapterId,
      parent_id: parentId,
      title,
      markdown,
    }),
  updateSection: (id, markdown) => put(`/api/sections/${id}`, { markdown }),
  deleteSection: (id) => del(`/api/sections/${id}`),
  // filters: { chapter: chapter slug, kind: "code" | "prose" } - both optional.
  search: (slug, q, filters = {}) => {
    const params = new URLSearchParams({ q });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    return get(`/api/books/${slug}/search?${params}`);
  },
  // A page of a book's glossary: { terms, total, matched }, filtered by q.
  glossary: (slug, { q = "", offset = 0, limit = 100 } = {}) =>
    get(`/api/books/${slug}/glossary?${new URLSearchParams({ q, offset, limit })}`),
  // Every dictionary and glossary: { q, results } for a word, { sources } without one.
  lookup: (q, limit) => get(`/api/lookup?${new URLSearchParams(q ? { q, ...(limit ? { limit } : {}) } : {})}`),
  importReport: (slug) => get(`/api/books/${slug}/import-report`),
  symbols: (slug) => get(`/api/books/${slug}/symbols`),
  imageUrl: (path) => `${API_URL}/images/${path}`,
  coverUrl: (filename) => `${API_URL}/covers/${filename}`,
  // { book, design }: the saved design (or null) and what an automatic one needs.
  coverDesign: (slug) => get(`/api/books/${slug}/cover-design`),
  // form: cover (the PNG) and design (JSON). Returns { cover_image }.
  saveCover: (slug, form) => sendForm("PUT", `/api/books/${slug}/cover`, form),
};
