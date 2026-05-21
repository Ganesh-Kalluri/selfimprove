/**
 * HeuristicMatcher.ts — Proximity-based self-healing DOM matching & heuristics engine
 * Scans, scores, and reconstructs question stems and options using structure and text signals.
 */

import { selectorRegistry } from "./SelectorRegistry";
import { htmlToLatex } from "../parser";
import { logger } from "../runtime";
import { VisibilityAnalyzer } from "./VisibilityAnalyzer";
import { DOMSnapshot } from "./DOMSnapshot";
import { LayoutGraph } from "./LayoutGraph";

export interface QuestionCandidateDiagnostic {
  source: string;
  selector?: string;
  tag: string;
  className: string;
  text: string;
  score: number;
  accepted: boolean;
  reason: string;
}

export interface QuestionCandidate {
  el: HTMLElement;
  latex: string;
  raw: string;
  score: number;
  source: string;
  selector?: string;
}

const PASSAGE_SELECTOR =
  ".question-passage, .passage-container, .passage-content, .passage-text, .ques-passage, .comp-passage, .instruction-text, .instruction-content, .direction-text, .direction-container, [class*='passage'], [class*='instruction'], [class*='direction']";

const EXCLUDED_QUESTION_SELECTOR =
  "button, nav, [class*='option'], [class*='Option'], [class*='nav'], table, tr, td, th, " +
  PASSAGE_SELECTOR;

const EXCLUDED_QUESTION_SELECTOR_WITH_PASSAGES_ALLOWED =
  "button, nav, [class*='option'], [class*='Option'], [class*='nav'], table, tr, td, th";

const ANSWER_OPTION_SELECTOR =
  ".option-item, .option, .option-row, .answer-option, .choice-item, .choice-option, [class*='option-item'], [class*='option'], [class*='Option'], [class*='choice'], [class*='Choice'], input[type='radio'], input[type='checkbox'], label";

const NON_CONTENT_CLASS_RE =
  /\b(accuracy|analytics|badge|chip|pill|marks?|time|timer|summary|filter|attempt|attempted|unattempted|skipped|status|score|toolbar|navbar|footer|header|panel|side|sidebar)\b/i;

const QUESTION_WORD_RE =
  /\b(evaluate|find|calculate|simplify|solve|determine|arrange|what|which|how|if the|select|choose)\b/i;

export function getElementText(el: Element | null): string {
  if (!el) return "";
  return ((el as HTMLElement).innerText || el.textContent || "").replace(/\s+/g, " ").trim();
}

export function getClassBlob(el: Element): string {
  const cls = typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className : "";
  return `${cls} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`.toLowerCase();
}

export function isInViewport(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.bottom > 0 && r.height > 0;
}

export function isElementVisibleForScraping(el: Element): boolean {
  if (el instanceof HTMLElement) {
    const analysis = VisibilityAnalyzer.analyze(el);
    // CSS-aware exception: if specifically hidden by CSS display/visibility rules
    // but contains obvious question/math text content, still consider it visible!
    if (analysis.isHiddenByCSS) {
      const text = getElementText(el);
      const hasMathOrStem = hasQuestionMathSignal(text) || QUESTION_WORD_RE.test(text);
      if (hasMathOrStem && text.length > 15) {
        return true;
      }
    }
    return analysis.isVisible;
  }

  // Fallback for non-HTMLElements
  let cur: Element | null = el;
  while (cur && cur !== document.body) {
    try {
      const style = window.getComputedStyle(cur);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
        return false;
      }
    } catch (_) {}
    cur = cur.parentElement;
  }

  const rect = el.getBoundingClientRect();
  return rect.width !== 0 || rect.height !== 0 || isInViewport(el);
}

export function isAnsweredAccuracyBadge(text: string): boolean {
  return /^\d+%?\s*answered\b/i.test(text) || /\banswered\s+correctly\b/i.test(text);
}

export function isQuestionJunkText(text: string): boolean {
  const raw = text.replace(/\s+/g, " ").trim();
  if (!raw) return true;
  if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(raw)) return true;
  if (isAnsweredAccuracyBadge(raw)) return true;
  if (
    /^(Question\s*No|Marks?\b|Your\b|You\b|Avg\b|Average\b|Correct$|Incorrect$|Wrong$|Not\s*Attempted|Unattempted|Skipped|View\s*Solution|Re-attempt|Previous|Next|Summary|Sections?|Question\s*Paper|Analytics|Filter|Attempt\s*\d+)/i.test(
      raw
    )
  ) {
    return true;
  }
  return false;
}

export function hasQuestionMathSignal(text: string): boolean {
  const raw = text.replace(/\s+/g, " ").trim();
  if (!raw || isAnsweredAccuracyBadge(raw)) return false;

  const hasOperator = /[+\-=<>?]/.test(raw) || /[\u00f7\u00d7\u221a]/.test(raw);
  const hasFraction = /\\frac\{|(?:^|\D)\d+\s*\/\s*\d+(?:\D|$)/.test(raw);
  const hasTexMath = raw.includes("$") || /\\(?:sqrt|sum|int|times|div|le|ge|angle)\b/.test(raw);
  const expressionLike = /\d/.test(raw) && hasOperator;

  return hasFraction || hasTexMath || expressionLike;
}

export function getDepth(el: Element): number {
  let depth = 0;
  let node: Element | null = el;
  while (node.parentElement) {
    depth++;
    node = node.parentElement;
  }
  return depth;
}

export function candidateRejectReason(
  el: HTMLElement,
  raw: string,
  latex: string,
  allowPassage = false
): string | null {
  if (!isElementVisibleForScraping(el) || !isInViewport(el)) return "hidden-or-offscreen";
  if (
    el.closest(
      allowPassage ? EXCLUDED_QUESTION_SELECTOR_WITH_PASSAGES_ALLOWED : EXCLUDED_QUESTION_SELECTOR
    )
  ) {
    return "excluded-container";
  }

  const classBlob = getClassBlob(el);
  const hasImage = latex.includes("<img");
  if (
    NON_CONTENT_CLASS_RE.test(classBlob) &&
    !hasQuestionMathSignal(raw) &&
    !QUESTION_WORD_RE.test(raw) &&
    !hasImage
  ) {
    return "metadata-class";
  }

  const cleanRaw = raw.trim();
  const cleanLatex = latex.trim();
  if (cleanRaw.length < 10 && cleanLatex.length < 10 && !hasImage) return "too-short";
  if (cleanRaw.length > 1800 || cleanLatex.length > 2500) return "too-long";
  if (isQuestionJunkText(cleanRaw) || isQuestionJunkText(cleanLatex.replace(/<[^>]+>/g, " ")))
    return "junk-text";

  const optionChildren = el.querySelectorAll(
    "[class*='option'], [class*='Option'], input[type='radio'], input[type='checkbox']"
  );
  if (optionChildren.length >= 2) {
    return "option-list";
  }

  return null;
}

export function scoreQuestionCandidate(el: HTMLElement, raw: string, latex: string): number {
  let score = selectorRegistry.scoreElement(el, "questionText");
  const combined = `${raw} ${latex}`;
  const goodLength = latex.length >= 20 && latex.length <= 1500;

  if (QUESTION_WORD_RE.test(combined)) score += 70;
  if (hasQuestionMathSignal(combined)) score += 65;
  if (goodLength) score += 30;
  if (/[?=]/.test(combined)) score += 15;
  score += Math.min(getDepth(el), 40);

  const childCount = el.children.length;
  if (childCount > 8) score -= 25;
  if (NON_CONTENT_CLASS_RE.test(getClassBlob(el))) score -= 50;

  // SnipCSS-inspired spatial layout and visual fingerprinting heuristic scores
  try {
    const layout = LayoutGraph.build(el);
    // Well-balanced aspect ratio characteristic of question panels (wider than tall, but not too thin)
    if (layout.rect.width > 200 && layout.rect.height > 60) {
      score += 15;
    }
    // Boost score for elements that have a structured internal box-model spacing
    if (layout.boxModel.padding.top > 4 || layout.boxModel.padding.left > 4) {
      score += 10;
    }
    // High-confidence container structures with sibling inputs / choices
    if (layout.children.length >= 2) {
      score += 10;
    }
  } catch (_) {}

  return score;
}

export function buildQuestionCandidate(
  el: HTMLElement,
  source: string,
  selector?: string
): { candidate: QuestionCandidate | null; diagnostic: QuestionCandidateDiagnostic } {
  const raw = getElementText(el);
  const latex = htmlToLatex(el);
  const reason = candidateRejectReason(el, raw, latex);
  const score = reason ? -1000 : scoreQuestionCandidate(el, raw, latex);
  const accepted = !reason && score >= 45;

  return {
    candidate: accepted ? { el, latex, raw, score, source, selector } : null,
    diagnostic: {
      source,
      selector,
      tag: el.tagName.toLowerCase(),
      className: typeof el.className === "string" ? el.className : "",
      text: (raw || latex.replace(/<[^>]+>/g, " ")).slice(0, 160),
      score,
      accepted,
      reason: reason || (accepted ? "accepted" : "low-score"),
    },
  };
}

export function collectHeuristicQuestionCandidates(
  root: ParentNode,
  source: string
): {
  candidates: QuestionCandidate[];
  diagnostics: QuestionCandidateDiagnostic[];
} {
  const candidates: QuestionCandidate[] = [];
  const diagnostics: QuestionCandidateDiagnostic[] = [];
  
  const walker = document.createTreeWalker(
    root as Node,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const tagName = node.nodeName.toLowerCase();
        const allowedTags = ["p", "div", "span", "h2", "h3", "h4", "td"];
        return allowedTags.includes(tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    }
  );

  let node = walker.nextNode() as HTMLElement | null;
  while (node) {
    const built = buildQuestionCandidate(node, source);
    diagnostics.push(built.diagnostic);
    if (built.candidate) candidates.push(built.candidate);
    node = walker.nextNode() as HTMLElement | null;
  }

  return { candidates, diagnostics };
}


export function getQuestionCandidateDiagnostics(
  limit = 10,
  root: ParentNode = document
): QuestionCandidateDiagnostic[] {
  const { diagnostics } = collectHeuristicQuestionCandidates(root, "diagnostic");
  return diagnostics
    .sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.score - a.score)
    .slice(0, limit);
}

export function compareDomOrder(a: Element, b: Element): number {
  if (a === b) return 0;
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

export function isAfterOrSame(a: Element, b: Element): boolean {
  return a === b || !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
}

export function isBefore(a: Element, b: Element): boolean {
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

export function findCurrentQuestionHeader(container: HTMLElement): HTMLElement | null {
  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_ELEMENT,
    null
  );
  let node = walker.nextNode() as HTMLElement | null;
  while (node) {
    if (node.children.length <= 8) {
      const text = getElementText(node);
      if (/^Question\s*No[\.\s]*\d+/i.test(text) && isInViewport(node)) {
        return node;
      }
    }
    node = walker.nextNode() as HTMLElement | null;
  }
  return null;
}

export function findNearestCommonAncestor(nodes: HTMLElement[]): HTMLElement | null {
  if (nodes.length === 0) return null;
  if (nodes.length === 1) return nodes[0];

  let current: HTMLElement | null = nodes[0].parentElement;
  while (current) {
    let containsAll = true;
    for (let i = 1; i < nodes.length; i++) {
      if (!current.contains(nodes[i])) {
        containsAll = false;
        break;
      }
    }
    if (containsAll) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

export async function findClassAgnosticContainer(): Promise<HTMLElement | null> {
  const allElements: HTMLElement[] = [];
  const walker = document.createTreeWalker(
    document.body || document.documentElement,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const tagName = node.nodeName.toLowerCase();
        const tags = ["div", "p", "span", "b", "strong", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th"];
        return tags.includes(tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    }
  );

  let node = walker.nextNode() as HTMLElement | null;
  while (node) {
    allElements.push(node);
    node = walker.nextNode() as HTMLElement | null;
  }

  const headerCandidates: HTMLElement[] = [];
  const headerRegex = /(?:Question|Q\.?|Que\.?|Ques\.?)\s*(?:No\.?)?\s*(\d+)/i;
  for (const el of allElements) {
    if (el.children.length > 8) continue;
    const txt = getElementText(el);
    if (headerRegex.test(txt) && isInViewport(el) && isElementVisibleForScraping(el)) {
      headerCandidates.push(el as HTMLElement);
    }
  }

  if (headerCandidates.length === 0) return null;

  headerCandidates.sort(compareDomOrder);

  for (const headerEl of headerCandidates) {
    const nextHeader = headerCandidates.find(
      (other) => other !== headerEl && isBefore(headerEl, other)
    );

    const choices: HTMLElement[] = [];
    const choiceSelectors = [
      "input[type='radio']",
      "input[type='checkbox']",
      "[role='radio']",
      "[role='checkbox']",
      ".option-item",
      ".option-row",
      ".option",
      ".choice-item",
      ".choice-option",
    ];

    const allChoiceEls = Array.from(
      document.querySelectorAll(choiceSelectors.join(", "))
    ) as HTMLElement[];
    for (const choiceEl of allChoiceEls) {
      if (!isElementVisibleForScraping(choiceEl) || !isInViewport(choiceEl)) continue;
      if (!isBefore(headerEl, choiceEl)) continue;
      if (nextHeader && !isBefore(choiceEl, nextHeader)) continue;

      if (!choices.some((c) => c.contains(choiceEl) || choiceEl.contains(c))) {
        choices.push(choiceEl);
      }
    }

    if (choices.length < 2) {
      const legacyChoices = Array.from(
        document.querySelectorAll(ANSWER_OPTION_SELECTOR)
      ) as HTMLElement[];
      for (const choiceEl of legacyChoices) {
        if (!isElementVisibleForScraping(choiceEl) || !isInViewport(choiceEl)) continue;
        if (!isBefore(headerEl, choiceEl)) continue;
        if (nextHeader && !isBefore(choiceEl, nextHeader)) continue;
        if (!choices.some((c) => c.contains(choiceEl) || choiceEl.contains(c))) {
          choices.push(choiceEl);
        }
      }
    }

    if (choices.length < 2) continue;

    const nodesToFindAncestor = [headerEl, ...choices];
    const ancestor = findNearestCommonAncestor(nodesToFindAncestor);
    if (!ancestor) continue;

    let cur: HTMLElement | null = ancestor;
    let boundingContainer: HTMLElement | null = null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const rect = cur.getBoundingClientRect();
      const w = rect.width || cur.offsetWidth || 0;
      const h = rect.height || cur.offsetHeight || 0;
      if (w > 300 && h > 150) {
        boundingContainer = cur;
        break;
      }
      cur = cur.parentElement;
    }

    if (boundingContainer) {
      return boundingContainer;
    }

    let fallbackCur = ancestor;
    for (let i = 0; i < 4; i++) {
      if (
        fallbackCur.parentElement &&
        fallbackCur.parentElement !== document.body &&
        fallbackCur.parentElement !== document.documentElement
      ) {
        fallbackCur = fallbackCur.parentElement;
      } else {
        break;
      }
    }
    return fallbackCur;
  }

  return null;
}

export async function findVisibleQuestionContainer(): Promise<HTMLElement | null> {
  try {
    const agnostic = await findClassAgnosticContainer();
    if (agnostic) {
      logger.info(
        "EXTRACTOR",
        "Found class-agnostic container:",
        agnostic.tagName,
        agnostic.className
      );
      return agnostic;
    }
  } catch (err: any) {
    logger.warn("EXTRACTOR", "Class-agnostic container resolution failed:", err.message);
  }

  const allElements: HTMLElement[] = [];
  const walker = document.createTreeWalker(
    document.body || document.documentElement,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const tagName = node.nodeName.toLowerCase();
        const tags = ["div", "p", "span", "b", "strong", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th"];
        return tags.includes(tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    }
  );

  let node = walker.nextNode() as HTMLElement | null;
  while (node) {
    allElements.push(node);
    node = walker.nextNode() as HTMLElement | null;
  }
  let headerEl: HTMLElement | null = null;

  for (const el of allElements) {
    if (el.children.length > 8) continue;
    const txt = getElementText(el);
    if (/^Question\s*No[\.\s]*\d+/i.test(txt) && isInViewport(el)) {
      headerEl = el as HTMLElement;
      break;
    }
  }

  if (!headerEl) return null;

  const containerSelectors = await selectorRegistry.getSelectors("questionContainer");
  for (const sel of containerSelectors) {
    try {
      const matched = headerEl.closest(sel) as HTMLElement;
      if (matched && matched.offsetHeight > 200) {
        await selectorRegistry.reportSuccess("questionContainer", sel);
        return matched;
      }
    } catch (_) {}
  }

  let container: HTMLElement | null = headerEl.parentElement;
  for (let depth = 0; depth < 12 && container && container !== document.body; depth++) {
    const h = container.offsetHeight || 0;
    const options = container.querySelectorAll(
      "[class*='option'], [class*='Option'], input[type='radio']"
    );
    if (h > 240 && options.length >= 2) {
      return container;
    }
    container = container.parentElement;
  }

  container = headerEl;
  for (
    let i = 0;
    i < 6 && container.parentElement && container.parentElement !== document.body;
    i++
  ) {
    container = container.parentElement;
  }

  return container;
}
