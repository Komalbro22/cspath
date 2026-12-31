import sanitizeHtml from "sanitize-html";

const HTML_ALLOWED_TAGS = [
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "hr",
  "div",
  "span",
  "section",
  "article",
  "aside",
  "header",
  "figure",
  "figcaption",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "small",
  "sub",
  "sup",
  "mark",
  "kbd",
  "abbr",
  "a",
  "blockquote",
  "code",
  "pre",
];

// Strictly safe geometric SVG diagram tags (NO script, foreignObject, image, a, animate, use)
const SVG_ALLOWED_TAGS = [
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "defs",
  "marker",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "title",
  "desc",
];

const ALLOWED_TAGS = [...HTML_ALLOWED_TAGS, ...SVG_ALLOWED_TAGS];

// Safe inline CSS properties allowed on study notes (visual styling only; NO positioning/URLs/scripting).
const SAFE_CSS_PROPS = new Set([
  "color",
  "background",
  "background-color",
  "border",
  "border-left",
  "border-right",
  "border-top",
  "border-bottom",
  "border-color",
  "border-width",
  "border-style",
  "border-radius",
  "border-collapse",
  "padding",
  "padding-left",
  "padding-right",
  "padding-top",
  "padding-bottom",
  "margin",
  "margin-left",
  "margin-right",
  "margin-top",
  "margin-bottom",
  "font-size",
  "font-weight",
  "font-style",
  "font-family",
  "text-align",
  "text-decoration",
  "text-transform",
  "letter-spacing",
  "line-height",
  "display",
  "gap",
  "row-gap",
  "column-gap",
  "align-items",
  "justify-content",
  "flex-wrap",
  "flex-direction",
  "grid-template-columns",
  "width",
  "min-width",
  "max-width",
  "vertical-align",
  "white-space",
  "box-sizing",
  "list-style-type",
  "opacity",
  "overflow-x",
]);

const SAFE_DISPLAY_VALUES = new Set([
  "inline",
  "inline-block",
  "block",
  "flex",
  "inline-flex",
  "grid",
  "table",
  "table-cell",
  "table-row",
]);

const DANGEROUS_CSS_VALUE_RE =
  /url\s*\(|expression\s*\(|javascript:|vbscript:|data:|@import|behavior\s*:|-moz-binding|\\|<|>|;/i;

const DANGEROUS_SVG_ATTR_VALUE_RE =
  /javascript:|vbscript:|data:|(?:https?:)?\/\//i;

function sanitizeCssDeclarations(rawStyle: string): string {
  if (!rawStyle) return "";
  const safePairs: string[] = [];

  for (const part of rawStyle.split(";")) {
    const colonIdx = part.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = part.slice(0, colonIdx).trim().toLowerCase();
    const val = part.slice(colonIdx + 1).trim();
    if (!prop || !val) continue;
    if (!SAFE_CSS_PROPS.has(prop)) continue;
    if (DANGEROUS_CSS_VALUE_RE.test(val)) continue;
    if (prop === "display" && !SAFE_DISPLAY_VALUES.has(val.toLowerCase())) {
      continue;
    }
    // Strip !important so print CSS and dark-mode contrast safeguards still win when needed.
    const cleanVal = val.replace(/\s*!important\s*$/i, "").trim();
    if (!cleanVal) continue;
    safePairs.push(`${prop}: ${cleanVal}`);
  }

  return safePairs.join("; ");
}

function resolveCssVars(value: string, vars: Map<string, string>): string {
  return value.replace(
    /var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g,
    (_m, name: string, fallback?: string) => vars.get(name) ?? (fallback?.trim() || "")
  );
}

/**
 * Extracts CSS custom properties (`--var`) and simple/scoped single-class rules
 * (e.g. `.callout`, `.ch1-notes .callout`, `span.badge-hq`) from `<style>` blocks
 * in a pasted Gemini/rich HTML document so safe visual declarations are inlined
 * onto matching elements WITHOUT ever emitting a `<style>` tag.
 */
function extractSafeClassStyles(raw: string): Map<string, string> {
  const vars = new Map<string, string>();
  const map = new Map<string, string>();
  const styleBlocks = Array.from(raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi));

  // Pass 1: collect safe CSS custom properties from :root / wrapper rules.
  for (const block of styleBlocks) {
    const css = block[1].replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);?/g)) {
      const val = m[2].trim();
      if (!DANGEROUS_CSS_VALUE_RE.test(val)) {
        vars.set(m[1], val);
      }
    }
  }

  // Pass 2: collect visual rules for standalone or scoped trailing class selectors.
  for (const block of styleBlocks) {
    const css = block[1].replace(/\/\*[\s\S]*?\*\//g, "");
    const rules = css.matchAll(/([^{}@]+)\{([^{}]+)\}/g);
    for (const rule of rules) {
      const selectorGroup = rule[1].trim();
      const resolvedBody = resolveCssVars(rule[2], vars);
      const safeDecls = sanitizeCssDeclarations(resolvedBody);
      if (!safeDecls) continue;

      for (const rawSel of selectorGroup.split(",")) {
        const sel = rawSel.trim();
        // Match standalone `.foo`, element-qualified `span.foo`, or scoped `.wrap .foo`
        const m = sel.match(/(?:^|\s)(?:[a-zA-Z][a-zA-Z0-9]*)?\.([a-zA-Z_-][a-zA-Z0-9_-]*)$/);
        if (!m) continue;
        const cls = m[1];
        const prev = map.get(cls);
        map.set(cls, prev ? `${prev}; ${safeDecls}` : safeDecls);
      }
    }
  }
  return map;
}

function mergeSafeStyles(a: string, b: string): string {
  const combined = [a, b].filter(Boolean).join("; ");
  if (!combined) return "";
  // Later declarations override earlier ones cleanly (inline style beats class style).
  const deduped = new Map<string, string>();
  for (const part of combined.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k && v) deduped.set(k, v);
  }
  return Array.from(deduped.entries())
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
}

function filterSafeClassList(rawClass: string): string {
  if (!rawClass) return "";
  return rawClass
    .split(/\s+/)
    .filter((c) => /^[a-zA-Z0-9_-]{1,40}$/.test(c))
    .slice(0, 8)
    .join(" ");
}

function extractInnerBodyIfFullDocument(raw: string): string {
  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1];
  return raw;
}

function wrapTablesInScrollContainer(html: string): string {
  // Remove any previously added scroll wrappers first so re-saving never double-wraps.
  const unwrapped = html
    .replace(/<div class="note-table-scroll">\s*(<table\b)/gi, "$1")
    .replace(/(<\/table>)\s*<\/div>/gi, "$1");

  return unwrapped
    .replace(/<table(\b[^>]*)>/gi, '<div class="note-table-scroll"><table$1>')
    .replace(/<\/table>/gi, "</table></div>");
}

function createVisualTagTransform(
  tagOut: string,
  classStyles: Map<string, string>
): sanitizeHtml.Transformer {
  return (_tagName, attribs) => {
    const next: sanitizeHtml.Attributes = {};
    const classList = filterSafeClassList(attribs.class ?? "");
    let fromClass = "";
    if (classList) {
      next.class = classList;
      for (const cls of classList.split(" ")) {
        const decl = classStyles.get(cls);
        if (decl) fromClass = mergeSafeStyles(fromClass, decl);
      }
    }
    const inlineSafe = sanitizeCssDeclarations(attribs.style ?? "");
    const merged = mergeSafeStyles(fromClass, inlineSafe);
    if (merged) next.style = merged;

    if (attribs.title) next.title = attribs.title;
    if (tagOut === "ol" && attribs.start && /^\d+$/.test(attribs.start)) {
      next.start = attribs.start;
    }
    if ((tagOut === "th" || tagOut === "td") && attribs.colspan && /^\d+$/.test(attribs.colspan)) {
      next.colspan = attribs.colspan;
    }
    if ((tagOut === "th" || tagOut === "td") && attribs.rowspan && /^\d+$/.test(attribs.rowspan)) {
      next.rowspan = attribs.rowspan;
    }
    if (tagOut === "th" && attribs.scope && /^(row|col|rowgroup|colgroup)$/.test(attribs.scope)) {
      next.scope = attribs.scope;
    }
    return { tagName: tagOut, attribs: next };
  };
}

function sanitizeSvgAttribs(
  tagName: string,
  attribs: sanitizeHtml.Attributes
): { tagName: string; attribs: sanitizeHtml.Attributes } {
  const next: sanitizeHtml.Attributes = {};
  for (const [k, v] of Object.entries(attribs)) {
    const lower = k.toLowerCase();
    // Strip all event handlers and dangerous attributes.
    if (lower.startsWith("on") || lower === "href" || lower === "xlink:href") continue;
    if (lower === "style") {
      const safe = sanitizeCssDeclarations(v);
      if (safe) next.style = safe;
      continue;
    }
    // Block external URLs inside fill/stroke/clip-path/filter/etc., while allowing local url(#id) refs.
    if (DANGEROUS_SVG_ATTR_VALUE_RE.test(v)) continue;
    if (/url\s*\(/i.test(v) && !/^url\s*\(\s*#[a-zA-Z0-9_-]+\s*\)$/.test(v.trim())) {
      continue;
    }
    // Preserve camelCase SVG attribute names (viewBox, markerEnd, strokeWidth, etc.).
    next[k] = v;
  }
  return { tagName, attribs: next };
}

const SVG_ATTR_LIST = [
  "xmlns",
  "viewBox",
  "viewbox",
  "preserveAspectRatio",
  "preserveaspectratio",
  "width",
  "height",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "d",
  "points",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "opacity",
  "font-size",
  "font-weight",
  "font-style",
  "font-family",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "letter-spacing",
  "transform",
  "marker-end",
  "marker-start",
  "marker-mid",
  "markerWidth",
  "markerHeight",
  "markerUnits",
  "refX",
  "refY",
  "orient",
  "id",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientUnits",
  "clip-path",
  "role",
  "aria-label",
  "aria-hidden",
  "class",
  "style",
];

/**
 * Rich, XSS-safe server-side sanitizer for Study notes, Questions, Answers, and Formats.
 * - Preserves Gemini/rich HTML visuals: callout boxes, colored badges, section bars,
 *   safe inline styles, simple `<style>` class rules (inlined safely), and inline `<svg>` diagrams.
 * - Strictly blocks `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `<style>` tags,
 *   `<foreignObject>`, event handlers (`on*`), `javascript:` / `data:` URLs, CSS `url()`,
 *   and fixed/absolute positioning.
 * - Normalizes `<h1>` down to `<h2>` so pages keep a single semantic `<h1>`.
 * - Wraps every `<table>` in `.note-table-scroll` for clean 360px mobile overflow.
 */
export function sanitizeStudyHtml(raw: string): string {
  const input = raw ?? "";
  const classStyles = extractSafeClassStyles(input);
  const source = extractInnerBodyIfFullDocument(input);

  const allowedAttributes: Record<string, string[]> = {
    a: ["href", "title", "target", "rel", "class", "style"],
  };
  for (const tag of HTML_ALLOWED_TAGS) {
    if (tag === "a") continue;
    const base = ["class", "style", "title"];
    if (tag === "ol") base.push("start");
    if (tag === "th") base.push("colspan", "rowspan", "scope");
    if (tag === "td") base.push("colspan", "rowspan");
    allowedAttributes[tag] = base;
  }
  for (const tag of SVG_ALLOWED_TAGS) {
    allowedAttributes[tag] = SVG_ATTR_LIST;
  }

  const transformTags: Record<string, sanitizeHtml.Transformer> = {
    h1: createVisualTagTransform("h2", classStyles),
    a: (_tagName, attribs) => {
      const href = (attribs.href ?? "").trim();
      const isMailto = href.toLowerCase().startsWith("mailto:");
      const next: sanitizeHtml.Attributes = {};
      if (href) next.href = href;
      if (attribs.title) next.title = attribs.title;
      const cls = filterSafeClassList(attribs.class ?? "");
      if (cls) next.class = cls;
      const st = sanitizeCssDeclarations(attribs.style ?? "");
      if (st) next.style = st;
      if (!isMailto) {
        next.target = "_blank";
        next.rel = "noopener noreferrer";
      }
      return { tagName: "a", attribs: next };
    },
  };

  for (const tag of HTML_ALLOWED_TAGS) {
    if (tag === "a") continue;
    transformTags[tag] = createVisualTagTransform(tag, classStyles);
  }
  for (const tag of SVG_ALLOWED_TAGS) {
    transformTags[tag] = sanitizeSvgAttribs;
  }

  const clean = sanitizeHtml(source, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes,
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      a: ["http", "https", "mailto"],
    },
    parser: {
      lowerCaseTags: false,
      lowerCaseAttributeNames: false,
    },
    // Completely discard contents of dangerous tags (NEVER emit script/style/iframe/foreignObject).
    nonTextTags: [
      "script",
      "style",
      "textarea",
      "option",
      "noscript",
      "iframe",
      "object",
      "embed",
      "foreignObject",
      "head",
      "title",
      "form",
    ],
    disallowedTagsMode: "discard",
    transformTags,
  });

  // Normalize any stray uppercase HTML tags that slip through with lowerCaseTags: false
  const normalized = clean
    .replace(/<\/?(H1)\b/gi, (m) => m.toLowerCase().replace("h1", "h2"))
    .trim();

  return wrapTablesInScrollContainer(normalized);
}
