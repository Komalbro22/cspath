import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = [
  "h2",
  "h3",
  "h4",
  "p",
  "br",
  "hr",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "strong",
  "b",
  "em",
  "i",
  "mark",
  "a",
  "blockquote",
  "code",
  "pre",
];

function extractInnerBodyIfFullDocument(raw: string): string {
  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1];
  return raw;
}

function wrapTablesInScrollContainer(html: string): string {
  // Wrap top-level/unwrapped <table>...</table> blocks so wide tables scroll cleanly inside their own box at 360px.
  return html
    .replace(/<table(\b[^>]*)>/gi, '<div class="note-table-scroll"><table$1>')
    .replace(/<\/table>/gi, "</table></div>");
}

/**
 * Strict server-side allow-list sanitizer for Study notes, Questions, Answers, and Formats.
 * - Strips scripts, iframes, styles, event handlers, inline styles, classes, and IDs.
 * - Normalizes <h1> down to <h2> so pages keep a single semantic <h1>.
 * - Enforces safe link schemes (http, https, mailto) + target="_blank" rel="noopener noreferrer".
 * - Wraps every <table> in `.note-table-scroll` for clean 360px mobile overflow.
 */
export function sanitizeStudyHtml(raw: string): string {
  const source = extractInnerBodyIfFullDocument(raw ?? "");

  const clean = sanitizeHtml(source, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      a: ["http", "https", "mailto"],
    },
    // Completely discard contents of dangerous tags (not just the tag wrappers).
    nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed", "svg", "head", "title"],
    disallowedTagsMode: "discard",
    transformTags: {
      h1: () => ({ tagName: "h2", attribs: {} }),
      a: (_tagName, attribs) => {
        const href = (attribs.href ?? "").trim();
        const isMailto = href.toLowerCase().startsWith("mailto:");
        const next: sanitizeHtml.Attributes = {};
        if (href) next.href = href;
        if (attribs.title) next.title = attribs.title;
        if (!isMailto) {
          next.target = "_blank";
          next.rel = "noopener noreferrer";
        }
        return { tagName: "a", attribs: next };
      },
      ol: (_tagName, attribs) => {
        const next: sanitizeHtml.Attributes = {};
        if (attribs.start && /^\d+$/.test(attribs.start)) {
          next.start = attribs.start;
        }
        return { tagName: "ol", attribs: next };
      },
    },
    // Explicitly never allow inline style, class, or id attributes.
    exclusiveFilter: () => false,
  });

  return wrapTablesInScrollContainer(clean.trim());
}
