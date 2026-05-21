import type { TelemetryLog } from "../common/types";

class ContentLogger {
  private logs: TelemetryLog[] = [];
  private debugMode = false;

  constructor() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_settings"], (result) => {
        if (result?.mct_settings) {
          this.debugMode = !!result.mct_settings.debugMode;
        }
      });
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes.mct_settings?.newValue) {
          this.debugMode = !!changes.mct_settings.newValue.debugMode;
        }
      });
    }
  }

  private log(
    level: TelemetryLog["level"],
    module: string,
    message: string,
    details?: string
  ): void {
    const entry: TelemetryLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: new Date().toISOString(),
      level,
      module,
      message,
      details,
    };
    this.logs.push(entry);
    if (this.logs.length > 200) this.logs.shift();

    if (level !== "DEBUG" || this.debugMode) {
      console.log(`[${level}] [${module}] ${message}`, details || "");
    }
  }

  public debug(module: string, message: string, details?: string): void {
    this.log("DEBUG", module, message, details);
  }

  public info(module: string, message: string, details?: string): void {
    this.log("INFO", module, message, details);
  }

  public warn(module: string, message: string, details?: string): void {
    this.log("WARN", module, message, details);
  }

  public error(module: string, message: string, details?: string): void {
    this.log("ERROR", module, message, details);
  }
}

export const logger = new ContentLogger();

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: ThisParameterType<T>, ...args: Parameters<T>): void {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      func.apply(this, args);
    }, wait);
  };
}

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
  "ul",
  "ol",
  "li",
]);

const TABLE_TAGS = new Set(["table", "tbody", "td", "tfoot", "th", "thead", "tr"]);
const SAFE_IMAGE_PROTOCOLS = new Set(["http:", "https:", "data:"]);

function safeImageSrcValue(value: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value, window.location.href);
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

  if (node.nodeType !== Node.ELEMENT_NODE) return null;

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
  if (TABLE_TAGS.has(tag) && element.classList.contains("mct-table")) {
    clean.setAttribute("class", "mct-table");
  }

  if (tag === "td" || tag === "th") {
    for (const attr of ["colspan", "rowspan"]) {
      const value = element.getAttribute(attr);
      if (value && /^\d{1,2}$/.test(value)) clean.setAttribute(attr, value);
    }
  }

  if (tag === "img") {
    const src = safeImageSrcValue(element.getAttribute("src"));
    if (!src) return null;
    clean.setAttribute("src", src);
    clean.setAttribute("alt", (element.getAttribute("alt") || "Question image").slice(0, 120));
    clean.setAttribute("loading", "lazy");

    const width = element.getAttribute("width");
    const height = element.getAttribute("height");
    if (width) clean.setAttribute("width", width);
    if (height) clean.setAttribute("height", height);
  }

  for (const child of Array.from(element.childNodes)) {
    const safeChild = sanitizeNode(child, doc);
    if (safeChild) clean.appendChild(safeChild);
  }

  return clean;
}

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  const doc = document.implementation.createHTMLDocument("");
  const template = doc.createElement("template");
  template.innerHTML = input;

  const output = doc.createElement("div");
  for (const child of Array.from(template.content.childNodes)) {
    const safeChild = sanitizeNode(child, doc);
    if (safeChild) output.appendChild(safeChild);
  }
  return output.innerHTML;
}
