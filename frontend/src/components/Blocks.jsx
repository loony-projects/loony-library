import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { Check, Copy, WrapText } from "lucide-react";
import { api } from "../api";
import { highlightCode } from "../highlight";
import { renderBlock, renderInline } from "../renderMarkdown";

// Renders the block's own stored markdown (bold, italic, inline code,
// links - see tools/book-import/packages/markdown-parser/src/parseFile.js and backend/src/parseMarkdown.js,
// which keep the original source alongside the flattened `text` used for
// search) instead of the flattened plain text, so what's on the page
// matches what the editor's live preview already showed while writing it.
function Paragraph({ content }) {
  return (
    <p
      dangerouslySetInnerHTML={{
        __html: renderInline(content.markdown || content.text),
      }}
    />
  );
}

function ListBlock({ content }) {
  return (
    <div
      className="block-list"
      dangerouslySetInnerHTML={{ __html: renderBlock(content.markdown) }}
    />
  );
}

// Clicking it (or Enter / Space, it's focusable) shows it enlarged - see
// ImageLightbox, opened by the section page.
function ImageBlock({ content }) {
  const alt = content.alt || content.caption || "";
  return (
    <figure className="block-image">
      <img
        src={api.imageUrl(content.src)}
        alt={alt}
        tabIndex={0}
        role="button"
        aria-label={alt ? `Enlarge image: ${alt}` : "Enlarge image"}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.currentTarget.click();
          }
        }}
      />
      {content.caption && <figcaption>{content.caption}</figcaption>}
    </figure>
  );
}

function TableBlock({ content }) {
  return (
    <div
      className="block-table-wrap"
      dangerouslySetInnerHTML={{ __html: renderBlock(content.markdown) }}
    />
  );
}

function BlockquoteBlock({ content }) {
  return (
    <div
      className="block-blockquote"
      dangerouslySetInnerHTML={{ __html: renderBlock(content.markdown) }}
    />
  );
}

// `language` is the parser's normalized id ("rust" for a ```rs or
// ```rust,editable fence - see tools/book-import/packages/markdown-parser/src/
// languages.js); `lang` is the label exactly as written, the only field on
// blocks imported before normalization existed.
function CodeBlock({ content }) {
  const { html, language } = highlightCode(
    content.code,
    content.language || content.lang,
  );
  // Only the language the book gave: highlight.js's guess for an unlabelled
  // block is fine for colours but too unreliable to print.
  const given = content.language || content.lang;
  const label = given ? LANGUAGE_NAMES[given.toLowerCase()] ?? given : null;
  // Lines too long for the column scroll sideways; on a narrow screen that
  // hides most of them, so offer wrapping instead.
  const pre = useRef(null);
  const [overflows, setOverflows] = useState(false);
  const [wrap, setWrap] = useState(false);
  useEffect(() => {
    const el = pre.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setOverflows(el.scrollWidth > el.clientWidth + 1);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <figure className="block-code-frame">
      <div className="block-code-bar">
        <span className="block-code-lang">{label}</span>
        <span className="block-code-actions">
          {(overflows || wrap) && (
            <button
              type="button"
              className="block-code-copy"
              aria-pressed={wrap}
              onClick={() => setWrap((v) => !v)}
            >
              <WrapText aria-hidden="true" />
              {wrap ? "Unwrap" : "Wrap"}
            </button>
          )}
          <CopyButton text={content.code} />
        </span>
      </div>
      <pre ref={pre} className={wrap ? "block-code block-code-wrapped" : "block-code"}>
        <code
          className={`hljs language-${language}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </pre>
    </figure>
  );
}

const LANGUAGE_NAMES = {
  py: "Python", python: "Python", rs: "Rust", rust: "Rust",
  js: "JavaScript", javascript: "JavaScript", jsx: "JSX",
  ts: "TypeScript", typescript: "TypeScript", tsx: "TSX",
  sh: "Shell", bash: "Shell", shell: "Shell", console: "Shell", zsh: "Shell",
  c: "C", cpp: "C++", "c++": "C++", go: "Go", java: "Java", kotlin: "Kotlin",
  kt: "Kotlin", sql: "SQL", html: "HTML", css: "CSS", json: "JSON",
  yaml: "YAML", yml: "YAML", toml: "TOML", xml: "XML", erlang: "Erlang",
  text: "Text", plaintext: "Text", txt: "Text", markdown: "Markdown", md: "Markdown",
};

// Copies the block's code - its source text, not the highlighted HTML.
// navigator.clipboard needs a secure context (https, localhost); elsewhere
// a hidden textarea and execCommand do it.
function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }
  const Icon = copied ? Check : Copy;
  return (
    <button type="button" className="block-code-copy" onClick={copy} aria-label={copied ? "Copied" : "Copy code"}>
      <Icon aria-hidden="true" />
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

// "border: 1px solid #333; padding: 15px" -> { border: "1px solid #333",
// padding: "15px" } - React's style prop wants an object, not the raw
// attribute string.
function parseStyleAttribute(styleStr) {
  const style = {};
  for (const declaration of styleStr.split(";")) {
    const i = declaration.indexOf(":");
    if (i === -1) continue;
    const prop = declaration.slice(0, i).trim();
    const value = declaration.slice(i + 1).trim();
    if (!prop || !value) continue;
    style[prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
  }
  return style;
}

// A handful of HTML attributes React exposes under a different prop name
// than the one authors actually write.
const ATTR_TO_PROP = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
};

// Sanitizes the wrapper's own opening/closing tag (its attributes are
// otherwise never checked - only each child block sanitizes its own
// content) by round-tripping a placeholder-free version through DOMPurify,
// then reads the tag name and surviving attributes back out with the
// browser's own HTML parser rather than hand-rolled attribute parsing.
function sanitizeWrapperTag(openTag, closeTag) {
  const clean = DOMPurify.sanitize(`${openTag}${closeTag}`);
  const el = new DOMParser().parseFromString(clean, "text/html").body
    .firstElementChild;
  if (!el) return null; // DOMPurify rejected the tag entirely (e.g. <script>)
  const props = {};
  for (const attr of el.attributes) {
    if (attr.name === "style") {
      props.style = parseStyleAttribute(attr.value);
      continue;
    }
    props[ATTR_TO_PROP[attr.name] || attr.name] = attr.value;
  }
  return { tagName: el.tagName.toLowerCase(), props };
}

// A block-level HTML tag whose matching close tag was found later in the
// source (see mergeHtmlWrappers in parseMarkdown.js/parseFile.js) - renders
// as a real wrapping element around its children, each dispatched back
// through Block so ordinary markdown, nested HTML, code, images etc. all
// render exactly as they would as top-level blocks.
function HtmlWrapperBlock({ content }) {
  const parsed = sanitizeWrapperTag(content.openTag, content.closeTag);
  if (!parsed)
    return content.children.map((child, i) => <Block key={i} block={child} />);
  const Tag = parsed.tagName;
  return (
    <Tag {...parsed.props}>
      {content.children.map((child, i) => (
        <Block key={i} block={child} />
      ))}
    </Tag>
  );
}

// A standalone raw-HTML block from the source markdown - sanitized here,
// at render time, since this is persisted content shown to every future
// viewer (unlike the editor's own live preview, which only ever renders in
// the editing user's browser).
function HtmlBlock({ content }) {
  if (content.children) return <HtmlWrapperBlock content={content} />;
  return (
    <div
      className="block-html"
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content.html) }}
    />
  );
}

// An in-book heading that isn't a real document section (e.g. "a) Adding
// personal prenominal prefixes:" or "{a-}:" inside a worked example) - kept
// out of navigation, rendered in place as a minor heading instead. Keeps the
// heading's bold/italic/code when it had any (content.markdown, inline only).
// `anchor` is its id for "On this page" links (see OnThisPage.jsx).
function SubheadingBlock({ content, anchor }) {
  if (content.markdown)
    return (
      <h4
        id={anchor}
        className="block-subheading"
        dangerouslySetInnerHTML={{ __html: renderInline(content.markdown) }}
      />
    );
  return (
    <h4 id={anchor} className="block-subheading">
      {content.text}
    </h4>
  );
}

function ThematicBreakBlock() {
  return <hr className="block-thematic-break" />;
}

// A GFM footnote definition ("[^1]: ...") - rendered where it appears in the
// source, labelled so the in-text "[^1]" reference can be matched up by eye.
function FootnoteBlock({ content }) {
  const body = content.markdown.replace(/^\[\^[^\]]+\]:\s*/, "");
  return (
    <div className="block-footnote">
      <sup>{content.label}</sup>
      <div dangerouslySetInnerHTML={{ __html: renderBlock(body) }} />
    </div>
  );
}

// A link reference definition ("[label]: url") is link-target metadata, not
// visible text - kept in the data (and in the editor's markdown) but not
// rendered.
function DefinitionBlock() {
  return null;
}

// A markdown node the parser has no dedicated block type for, kept with its
// raw source rather than dropped - shown as that source text, escaped.
function UnknownBlock({ content }) {
  return <pre className="block-unknown">{content.markdown}</pre>;
}

const RENDERERS = {
  paragraph: Paragraph,
  list: ListBlock,
  image: ImageBlock,
  table: TableBlock,
  blockquote: BlockquoteBlock,
  subheading: SubheadingBlock,
  code: CodeBlock,
  html: HtmlBlock,
  thematic_break: ThematicBreakBlock,
  footnote: FootnoteBlock,
  definition: DefinitionBlock,
  unknown: UnknownBlock,
};

export default function Block({ block, anchor }) {
  const Renderer = RENDERERS[block.block_type];
  if (!Renderer) return null;
  return <Renderer content={block.content} anchor={anchor} />;
}
