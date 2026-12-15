const languageNames = (() => {
  try {
    return new Intl.DisplayNames(undefined, { type: "language" });
  } catch {
    return null;
  }
})();

// "ta" -> "Tamil". "und" (undetermined, the migration default) -> null so
// callers can simply skip it.
export function formatLanguage(code) {
  if (!code || code === "und") return null;
  try {
    return languageNames?.of(code) || code;
  } catch {
    return code;
  }
}

// A book's language as a `lang` attribute value (BCP 47, e.g. "brx", "hi"),
// for elements that hold the book's own text - so screen readers pronounce
// it and the browser hyphenates and picks fonts for that language. Undefined
// (no attribute) for "und" or a code the browser doesn't accept.
export function langAttr(code) {
  if (!code || code === "und") return undefined;
  try {
    return Intl.getCanonicalLocales(code)[0];
  } catch {
    return undefined;
  }
}

export function plural(count, word, pluralWord = `${word}s`) {
  return `${count} ${count === 1 ? word : pluralWord}`;
}

export function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
