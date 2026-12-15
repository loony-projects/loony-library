const languageNames = (() => {
  try {
    return new Intl.DisplayNames(undefined, { type: "language" });
  } catch {
    return null;
  }
})();

// "ta" -> "Tamil". "und" (undetermined, the migration default) -> null so
// callers can simply skip it.
// Languages some browsers have no name for (they echo the code back).
const LANGUAGE_NAMES = { brx: "Bodo" };

export function formatLanguage(code) {
  if (!code || code === "und") return null;
  try {
    const name = languageNames?.of(code);
    return name && name !== code ? name : LANGUAGE_NAMES[code] || code;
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

// "just now", "5 minutes ago", "3 days ago"; past a month, the date.
const TIME_UNITS = [
  ["year", 365 * 86400],
  ["month", 30 * 86400],
  ["week", 7 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];
export function timeAgo(value, now = Date.now()) {
  const seconds = Math.round((now - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds >= 30 * 86400)
    return new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const [unit, size] = TIME_UNITS.find(([, size]) => seconds >= size);
  return rtf.format(-Math.floor(seconds / size), unit);
}
