/**
 * Small allowlist sanitizer for scraped question markup.
 * It keeps math delimiters as text and preserves basic formatting/tables.
 */

const ALLOWED_TAGS = new Set([
  "b",
  "br",
  "div",
  "em",
  "i",
  "img",
  "p",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
]);

const TABLE_TAGS = new Set(["table", "tbody", "td", "tfoot", "th", "thead", "tr"]);
const SAFE_TABLE_CLASSES = new Set(["mct-table"]);
const SAFE_IMAGE_PROTOCOLS = new Set(["http:", "https:", "data:"]);

function sanitizeClassValue(value: string): string {
  return value
    .split(/\s+/)
    .filter((name) => SAFE_TABLE_CLASSES.has(name))
    .join(" ");
}

function safeSpanValue(value: string | null): string | null {
  if (!value) return null;
  if (!/^\d{1,2}$/.test(value)) return null;
  const parsed = Number(value);
  if (parsed < 1 || parsed > 20) return null;
  return String(parsed);
}

function safeImageSrcValue(value: string | null): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(
      value,
      typeof window !== "undefined" ? window.location.href : "https://testbook.com/"
    );
    if (!SAFE_IMAGE_PROTOCOLS.has(parsed.protocol)) return null;
    if (
      parsed.protocol === "data:" &&
      !/^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);/i.test(value)
    )
      return null;
    return parsed.href;
  } catch (_) {
    return null;
  }
}

function sanitizeNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent || "");
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const element = node as Element;
  const tag = element.tagName.toLowerCase();

  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = doc.createDocumentFragment();
    for (const child of Array.from(element.childNodes)) {
      const safeChild = sanitizeNode(child, doc);
      if (safeChild) fragment.appendChild(safeChild);
    }
    return fragment;
  }

  const clean = doc.createElement(tag);

  if (TABLE_TAGS.has(tag)) {
    const safeClass = sanitizeClassValue(element.getAttribute("class") || "");
    if (safeClass) clean.setAttribute("class", safeClass);
  }

  if (tag === "td" || tag === "th") {
    const colspan = safeSpanValue(element.getAttribute("colspan"));
    const rowspan = safeSpanValue(element.getAttribute("rowspan"));
    if (colspan) clean.setAttribute("colspan", colspan);
    if (rowspan) clean.setAttribute("rowspan", rowspan);
  }

  if (tag === "img") {
    const src = safeImageSrcValue(element.getAttribute("src"));
    const dataSrc = safeImageSrcValue(element.getAttribute("data-src"));
    if (!src && !dataSrc) return null;

    if (src) clean.setAttribute("src", src);
    if (dataSrc) clean.setAttribute("data-src", dataSrc);
    clean.setAttribute("alt", (element.getAttribute("alt") || "Question image").slice(0, 120));
    clean.setAttribute("loading", "lazy");
  }

  for (const child of Array.from(element.childNodes)) {
    const safeChild = sanitizeNode(child, doc);
    if (safeChild) clean.appendChild(safeChild);
  }

  return clean;
}

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";

  if (typeof document === "undefined") {
    return String(input)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const parserDoc = document.implementation.createHTMLDocument("");
  const template = parserDoc.createElement("template");
  template.innerHTML = input;

  const output = parserDoc.createElement("div");
  for (const child of Array.from(template.content.childNodes)) {
    const safeChild = sanitizeNode(child, parserDoc);
    if (safeChild) output.appendChild(safeChild);
  }

  return output.innerHTML;
}

export function setSafeHtml(element: Element | null, input: string | null | undefined): void {
  if (!element) return;
  element.innerHTML = sanitizeHtml(input);
}

export function escapeHtmlAttribute(input: string | null | undefined): string {
  return sanitizeHtml(input).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function stripHtmlToText(input: string | null | undefined): string {
  if (!input) return "";

  if (typeof document === "undefined") {
    return String(input)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const parserDoc = document.implementation.createHTMLDocument("");
  const holder = parserDoc.createElement("div");
  holder.innerHTML = sanitizeHtml(input)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(div|p|td|th|tr)>/gi, " ");
  return (holder.textContent || "").replace(/\s+/g, " ").trim();
}
