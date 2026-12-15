import test from "node:test";
import assert from "node:assert/strict";
import { blocksToMarkdown } from "../src/markdown.js";

test("a subheading goes back to markdown with its inline formatting, or as plain text", () => {
  const md = blocksToMarkdown([
    { block_type: "subheading", content: { text: "Vol-1 (Bases)", markdown: "Vol-1 *(Bases)*" } },
    { block_type: "subheading", content: { text: "Plain" } },
  ]);
  assert.equal(md, "## Vol-1 *(Bases)*\n\n## Plain");
});
