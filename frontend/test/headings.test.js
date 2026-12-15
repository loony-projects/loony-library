import test from "node:test";
import assert from "node:assert/strict";
import { headingAnchor, subheadingsOf } from "../src/lib/headings.js";

test("heading anchors come from the text, in any script, and stay unique", () => {
  assert.equal(headingAnchor("1.2 What's an LLM?"), "1-2-what-s-an-llm");
  assert.equal(headingAnchor("विषय सूची"), "विषय-सूची", "Devanagari letters and vowel signs kept");
  assert.equal(headingAnchor("—"), "heading");
  const blocks = [
    { id: "a", block_type: "subheading", content: { text: "Summary" } },
    { id: "b", block_type: "paragraph", content: { text: "Body" } },
    { id: "c", block_type: "subheading", content: { text: "Summary" } },
    { id: "d", block_type: "subheading", content: { text: "" } },
  ];
  assert.deepEqual(subheadingsOf(blocks), [
    { id: "a", anchor: "summary", text: "Summary" },
    { id: "c", anchor: "summary-2", text: "Summary" },
  ]);
});
