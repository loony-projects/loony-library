// Line diff for reviewing a section's draft against what's published.
//
// lineDiff(before, after) -> [{ type: "same" | "del" | "add", text }], in
// order: a longest-common-subsequence diff over lines, after trimming the
// lines both ends share. Past MAX_CELLS of LCS table (very long, mostly
// rewritten sections) the middle is shown as removed then added instead.
const MAX_CELLS = 4_000_000;

export function lineDiff(before, after) {
  const a = before.split("\n");
  const b = after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const same = (lines) => lines.map((text) => ({ type: "same", text }));
  const head = same(a.slice(0, start));
  const tail = same(a.slice(endA));
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  if (midA.length * midB.length > MAX_CELLS)
    return [
      ...head,
      ...midA.map((text) => ({ type: "del", text })),
      ...midB.map((text) => ({ type: "add", text })),
      ...tail,
    ];
  return [...head, ...lcsDiff(midA, midB), ...tail];
}

function lcsDiff(a, b) {
  const n = a.length;
  const m = b.length;
  // lengths[i][j]: LCS length of a[i..] and b[j..], flattened.
  const width = m + 1;
  const lengths = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lengths[i * width + j] =
        a[i] === b[j]
          ? lengths[(i + 1) * width + j + 1] + 1
          : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (lengths[(i + 1) * width + j] >= lengths[i * width + j + 1]) {
      out.push({ type: "del", text: a[i++] });
    } else {
      out.push({ type: "add", text: b[j++] });
    }
  }
  while (i < n) out.push({ type: "del", text: a[i++] });
  while (j < m) out.push({ type: "add", text: b[j++] });
  return out;
}

// Groups a diff into what to show: changed lines with `context` unchanged
// lines around them; longer unchanged runs fold into { type: "skip", count }.
export function withContext(diff, context = 3) {
  const keep = diff.map(() => false);
  diff.forEach((line, k) => {
    if (line.type === "same") return;
    for (let x = Math.max(0, k - context); x <= Math.min(diff.length - 1, k + context); x++)
      keep[x] = true;
  });
  const out = [];
  let skipped = 0;
  diff.forEach((line, k) => {
    if (keep[k]) {
      if (skipped) out.push({ type: "skip", count: skipped });
      skipped = 0;
      out.push(line);
    } else skipped++;
  });
  if (skipped) out.push({ type: "skip", count: skipped });
  return out;
}

export const diffStats = (diff) => ({
  added: diff.filter((l) => l.type === "add").length,
  removed: diff.filter((l) => l.type === "del").length,
});
