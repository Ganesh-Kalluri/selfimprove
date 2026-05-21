/**
 * ExtractorService.ts — Enterprise question extraction orchestrator
 * Combines structural analysis, metadata parsing, LaTeX normalization, and self-healing heuristics.
 */

import { selectorRegistry } from "./SelectorRegistry";
import { htmlToLatex } from "../parser";
import type { Question } from "../../common/types";
import { logger, sanitizeHtml } from "../runtime";
import {
  getElementText,
  getClassBlob,
  isInViewport,
  isElementVisibleForScraping,
  isAnsweredAccuracyBadge,
  isQuestionJunkText,
  hasQuestionMathSignal,
  findVisibleQuestionContainer,
  buildQuestionCandidate,
  collectHeuristicQuestionCandidates,
  QuestionCandidate,
  compareDomOrder,
  isBefore,
  isAfterOrSame,
  findCurrentQuestionHeader,
} from "./HeuristicMatcher";
import { ElementSerializer } from "./ElementSerializer";
import { DOMSnapshot, DOMSnapshotNode } from "./DOMSnapshot";
import { VisibilityAnalyzer } from "./VisibilityAnalyzer";
import { LayoutGraph } from "./LayoutGraph";

const PASSAGE_SELECTOR =
  ".question-passage, .passage-container, .passage-content, .passage-text, .ques-passage, .comp-passage, .instruction-text, .instruction-content, .direction-text, .direction-container, [class*='passage'], [class*='instruction'], [class*='direction']";

const ANSWER_OPTION_SELECTOR =
  ".option-item, .option, .option-row, .answer-option, .choice-item, .choice-option, [class*='option-item'], [class*='option'], [class*='Option'], [class*='choice'], [class*='Choice'], input[type='radio'], input[type='checkbox'], label";

const NON_CONTENT_CLASS_RE =
  /\b(accuracy|analytics|badge|chip|pill|marks?|time|timer|summary|filter|attempt|attempted|unattempted|skipped|status|score|toolbar|navbar|footer|header|panel|side|sidebar)\b/i;

const QUESTION_WORD_RE =
  /\b(evaluate|find|calculate|simplify|solve|determine|arrange|what|which|how|if the|select|choose)\b/i;

/**
 * Parses time formats like '01:23' or '02:15:30' into total seconds.
 */
export function parseTimeToSeconds(timeStr: string | null): number | null {
  if (!timeStr) return null;
  const clean = timeStr.replace(/[^0-9:]/g, "").trim();
  if (!clean) return null;
  const parts = clean.split(":");
  if (parts.length === 3) {
    return (
      (parseInt(parts[0]) || 0) * 3600 + (parseInt(parts[1]) || 0) * 60 + (parseInt(parts[2]) || 0)
    );
  }
  if (parts.length === 2) {
    return (parseInt(parts[0]) || 0) * 60 + (parseInt(parts[1]) || 0);
  }
  return parseInt(parts[0]) || null;
}

/**
 * Classifies the student's pacing against average solve times.
 */
export function classifySpeed(
  isCorrect: boolean,
  userSecs: number | null,
  avgSecs: number | null,
  status?: "Correct" | "Incorrect" | "Unattempted"
): string {
  if (status === "Unattempted") return "Unclassified";
  if (userSecs == null || avgSecs == null || avgSecs === 0) return "Unclassified";
  const ratio = userSecs / avgSecs;
  if (isCorrect) {
    if (ratio < 0.5) return "Superfast ✅";
    if (ratio < 1.2) return "On Time ✅";
    return "Slow ✅";
  }
  return ratio < 1.2 ? "On Time but Incorrect ❌" : "Slow and Incorrect ❌";
}

function findSolutionContainer(container: HTMLElement): HTMLElement | null {
  const selectors = [
    ".solution-container",
    ".explanation",
    ".sol-container",
    ".solution-wrapper",
    ".solution-content",
    ".solutionText",
    ".question-solution",
    ".explanation-container",
    ".solution",
    "[class*='solution-container']",
    "[class*='sol-container']",
    "[class*='explanation']"
  ];
  
  for (const selector of selectors) {
    try {
      const el = container.querySelector(selector) as HTMLElement;
      if (el && isElementVisibleForScraping(el)) {
        return el;
      }
    } catch (_) {}
  }

  // Fallback: heuristic match inside container
  const allInside = Array.from(container.querySelectorAll("*")) as HTMLElement[];
  for (const el of allInside) {
    if (!isElementVisibleForScraping(el)) continue;
    const text = getElementText(el).trim();
    if (/^(Solution|Explanation)$/i.test(text)) {
      let parent = el.parentElement;
      while (parent && parent !== container) {
        const childrenText = getElementText(parent).toLowerCase();
        if (
          childrenText.includes("formula used") ||
          childrenText.includes("calculation") ||
          childrenText.includes("given") ||
          parent.querySelector("img")
        ) {
          if (parent !== container && parent.offsetHeight > 40) {
            return parent;
          }
        }
        parent = parent.parentElement;
      }
    }
  }

  // Full page fallback
  const allPageElements = Array.from(document.querySelectorAll("*")) as HTMLElement[];
  for (const el of allPageElements) {
    if (!isElementVisibleForScraping(el) || !isInViewport(el)) continue;
    const txt = getElementText(el).trim();
    if (/^(Solution|Explanation)$/i.test(txt)) {
      let parent = el.parentElement;
      while (parent && parent !== document.body) {
        const childrenText = getElementText(parent).toLowerCase();
        if (
          childrenText.includes("formula used") ||
          childrenText.includes("calculation") ||
          childrenText.includes("given")
        ) {
          if (parent.offsetHeight > 40) {
            return parent;
          }
        }
        parent = parent.parentElement;
      }
    }
  }

  return null;
}

function firstRealOption(container: HTMLElement): HTMLElement | null {
  const sol = findSolutionContainer(container);
  const options = getOptionCandidates(container, sol).filter(isOptionCandidate).sort(compareDomOrder);
  return options[0] || null;
}

function normalizeQuestionFragment(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function leafQuestionCandidates(candidates: QuestionCandidate[]): QuestionCandidate[] {
  return candidates.filter((candidate) => {
    return !candidates.some((other) => {
      return (
        other !== candidate &&
        candidate.el.contains(other.el) &&
        normalizeQuestionFragment(other.raw).length >= 10
      );
    });
  });
}

function questionCandidatesWithinStemBounds(
  candidates: QuestionCandidate[],
  container: HTMLElement
): QuestionCandidate[] {
  const header = findCurrentQuestionHeader(container);
  const firstOption = firstRealOption(container);

  return candidates
    .filter((candidate) => {
      if (header && !isAfterOrSame(candidate.el, header)) return false;
      if (firstOption && !isBefore(candidate.el, firstOption)) return false;
      return candidate.el === container || container.contains(candidate.el);
    })
    .sort((a, b) => compareDomOrder(a.el, b.el));
}

function mergeQuestionFragments(candidates: QuestionCandidate[]): string {
  const parts: { key: string; html: string }[] = [];

  for (const candidate of candidates) {
    const key = normalizeQuestionFragment(candidate.latex || candidate.raw);
    if (!key) continue;
    if (parts.some((part) => part.key === key || part.key.includes(key))) continue;

    const containingIndex = parts.findIndex((part) => key.includes(part.key));
    if (containingIndex >= 0) {
      parts.splice(containingIndex, 1);
    }

    parts.push({ key, html: candidate.latex.trim() });
  }

  return parts
    .map((part) => part.html)
    .join("<br/><br/>")
    .trim();
}

function expandQuestionStem(
  best: QuestionCandidate,
  candidates: QuestionCandidate[],
  container: HTMLElement
): string {
  const bounded = questionCandidatesWithinStemBounds(candidates, container);
  const leaves = leafQuestionCandidates(bounded);
  const stemCandidates = leaves.length > 0 ? leaves : [best];
  const merged = mergeQuestionFragments(stemCandidates);
  return merged || best.latex;
}

function firstSrcsetUrl(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  if (!first) return null;
  return first.split(/\s+/)[0] || null;
}

function normalizeImageUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("blob:")) return null;
  if (trimmed.startsWith("data:") && trimmed.length > 2000) return null;
  const normalizedRaw = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;

  try {
    const url = new URL(normalizedRaw, window.location.href);
    if (!["http:", "https:", "data:"].includes(url.protocol)) return null;
    if (url.protocol === "data:" && !/^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);/i.test(trimmed))
      return null;
    return url.href;
  } catch (_) {
    return null;
  }
}

function imageCandidateUrl(img: HTMLImageElement): string | null {
  const raw =
    img.currentSrc ||
    img.getAttribute("src") ||
    img.getAttribute("data-src") ||
    img.getAttribute("data-lazy-src") ||
    img.getAttribute("data-original") ||
    img.getAttribute("ng-src") ||
    firstSrcsetUrl(img.getAttribute("srcset")) ||
    firstSrcsetUrl(img.getAttribute("data-srcset"));

  return normalizeImageUrl(raw);
}

function imageDimensions(img: HTMLImageElement): { width: number; height: number } {
  const rect = img.getBoundingClientRect();
  const widthAttr = Number(img.getAttribute("width")) || 0;
  const heightAttr = Number(img.getAttribute("height")) || 0;

  return {
    width: Math.max(rect.width || 0, img.naturalWidth || 0, widthAttr),
    height: Math.max(rect.height || 0, img.naturalHeight || 0, heightAttr),
  };
}

function isNonQuestionImage(
  img: HTMLImageElement,
  url: string,
  container: HTMLElement | null = null
): boolean {
  const blob =
    `${url} ${getClassBlob(img)} ${img.alt || ""} ${getElementText(img.parentElement)}`.toLowerCase();
  if (
    /(logo|favicon|avatar|profile|rating|feedback|playstore|appstore|download app|security|loader|spinner|beacon|googleads|doubleclick|facebook|bing|pixel|icon|bookmark|close|clear|bell|notification)/i.test(
      blob
    )
  ) {
    return true;
  }

  const closestExclude = img.closest(
    "button, nav, header, footer, .modal, [class*='modal'], [class*='analytics'], [class*='summary'], [class*='sidebar'], [class*='side-bar']"
  );
  if (closestExclude) {
    if (!container || container.contains(closestExclude)) {
      return true;
    }
  }

  return false;
}

function isWithinQuestionMediaArea(
  img: HTMLImageElement,
  container: HTMLElement | null,
  header: HTMLElement | null = null,
  allHeaders: HTMLElement[] | null = null
): boolean {
  if (!container) return isInViewport(img);
  if (container.contains(img)) return true;

  const imgRect = img.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();

  const isToTheLeft = imgRect.right <= containerRect.left + 50;
  if (isToTheLeft) {
    return isInViewport(img);
  }

  const resolvedHeader = header || findCurrentQuestionHeader(container);

  const resolvedAllHeaders =
    allHeaders ||
    (Array.from(document.querySelectorAll("*")).filter((el) => {
      const txt = getElementText(el);
      return (
        /^(?:Question|Q\.?|Que\.?|Ques\.?)\s*(?:No\.?)?\s*(\d+)/i.test(txt) &&
        isElementVisibleForScraping(el)
      );
    }) as HTMLElement[]);

  if (resolvedHeader) {
    const nextHeader = resolvedAllHeaders.find(
      (h) => h !== resolvedHeader && isBefore(resolvedHeader, h)
    );
    if (nextHeader) {
      const nextHeaderRect = nextHeader.getBoundingClientRect();
      if (imgRect.top >= nextHeaderRect.top - 10) {
        return false;
      }
    }

    const prevHeader = resolvedAllHeaders.find(
      (h) => h !== resolvedHeader && isBefore(h, resolvedHeader)
    );
    if (prevHeader) {
      const prevHeaderRect = prevHeader.getBoundingClientRect();
      if (imgRect.bottom <= prevHeaderRect.bottom + 10) {
        return false;
      }
    }
  }

  return isInViewport(img);
}

export function extractQuestionImageUrls(container: HTMLElement | null, solutionContainer?: HTMLElement | null): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const roots = container ? [container, document.body] : [document.body];

  const header = container ? findCurrentQuestionHeader(container) : null;
  const allHeaders = container
    ? (Array.from(document.querySelectorAll("*")).filter((el) => {
        const txt = getElementText(el);
        return (
          /^(?:Question|Q\.?|Que\.?|Ques\.?)\s*(?:No\.?)?\s*(\d+)/i.test(txt) &&
          isElementVisibleForScraping(el)
        );
      }) as HTMLElement[])
    : [];

  for (const root of roots) {
    for (const img of Array.from(root.querySelectorAll("img"))) {
      const image = img as HTMLImageElement;
      if (!isElementVisibleForScraping(image) || !isInViewport(image)) continue;

      const url = imageCandidateUrl(image);
      if (
        !url ||
        seen.has(url) ||
        isNonQuestionImage(image, url, container) ||
        !isWithinQuestionMediaArea(image, container, header, allHeaders) ||
        (solutionContainer && solutionContainer.contains(image))
      ) {
        continue;
      }

      const dimensions = imageDimensions(image);
      const parentBlob = `${getClassBlob(image.parentElement || image)} ${getElementText(image.parentElement)}`;
      const isLarge = dimensions.width >= 120 && dimensions.height >= 80;
      const isQuestionContext =
        /(graph|chart|diagram|figure|image|table|passage|comprehension|question|data|bar)/i.test(
          `${parentBlob} ${image.alt || ""} ${url}`
        );
      const isTestbookCdn = /storage\.googleapis\.com\/tb-img/i.test(url) || /cdn\.testbook\.com/i.test(url);

      if (!isLarge && !isQuestionContext && !isTestbookCdn) continue;

      seen.add(url);
      urls.push(url);
    }
  }

  return urls;
}

export function buildImageNote(urls: string[]): string {
  if (urls.length === 0) return "";
  const imageLines = urls.map((url, index) => {
    const safeUrl = escapeHtmlAttributeValue(url);
    return `<img src="${safeUrl}" alt="Question image ${index + 1}" />`;
  });
  return ["Question image(s):", ...imageLines].join("\n");
}

function escapeHtmlAttributeValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function extractQuestionTextSubtree(container: HTMLElement, solutionContainer?: HTMLElement | null): string {
  const allInside = Array.from(container.querySelectorAll("*")) as HTMLElement[];
  const options = getOptionCandidates(container, solutionContainer).filter(isOptionCandidate);

  for (const opt of options) {
    opt.setAttribute("data-mct-remove", "true");
    for (const child of Array.from(opt.querySelectorAll("*"))) {
      (child as HTMLElement).setAttribute("data-mct-remove", "true");
    }
  }

  const extraOptions = Array.from(
    container.querySelectorAll(ANSWER_OPTION_SELECTOR)
  ) as HTMLElement[];
  for (const opt of extraOptions) {
    opt.setAttribute("data-mct-remove", "true");
    for (const child of Array.from(opt.querySelectorAll("*"))) {
      (child as HTMLElement).setAttribute("data-mct-remove", "true");
    }
  }

  if (solutionContainer && container.contains(solutionContainer)) {
    solutionContainer.setAttribute("data-mct-remove", "true");
    for (const child of Array.from(solutionContainer.querySelectorAll("*"))) {
      (child as HTMLElement).setAttribute("data-mct-remove", "true");
    }
  }

  for (const el of allInside) {
    if (el.getAttribute("data-mct-remove") === "true") continue;

    const tagName = el.tagName.toLowerCase();
    if (["button", "nav", "input", "select", "textarea", "form"].includes(tagName)) {
      el.setAttribute("data-mct-remove", "true");
      continue;
    }

    const text = getElementText(el);
    const headerRegex = /^(?:Question|Q\.?|Que\.?|Ques\.?)\s*(?:No\.?)?\s*(\d+)\s*$/i;
    if (headerRegex.test(text)) {
      el.setAttribute("data-mct-remove", "true");
      continue;
    }

    const classBlob = getClassBlob(el);
    if (NON_CONTENT_CLASS_RE.test(classBlob)) {
      if (
        !hasQuestionMathSignal(text) &&
        !QUESTION_WORD_RE.test(text) &&
        !el.querySelector("img")
      ) {
        el.setAttribute("data-mct-remove", "true");
        continue;
      }
    }

    if (
      isQuestionJunkText(text) &&
      !hasQuestionMathSignal(text) &&
      !QUESTION_WORD_RE.test(text) &&
      !el.querySelector("img")
    ) {
      el.setAttribute("data-mct-remove", "true");
      continue;
    }

    if (!isElementVisibleForScraping(el)) {
      el.setAttribute("data-mct-remove", "true");
      continue;
    }
  }

  const clone = container.cloneNode(true) as HTMLElement;

  const markedInClone = Array.from(clone.querySelectorAll("[data-mct-remove='true']"));
  for (const el of markedInClone) {
    el.remove();
  }

  clone.removeAttribute("data-mct-remove");
  for (const el of Array.from(clone.querySelectorAll("*"))) {
    el.removeAttribute("data-mct-remove");
  }

  container.removeAttribute("data-mct-remove");
  for (const el of allInside) {
    el.removeAttribute("data-mct-remove");
  }

  return htmlToLatex(clone, { skipOptions: true });
}

export async function extractQuestionText(container: HTMLElement): Promise<string> {
  const selectors = await selectorRegistry.getSelectors("questionText");
  const selectorCandidates: QuestionCandidate[] = [];

  for (const sel of selectors) {
    try {
      const matches = Array.from(container.querySelectorAll(sel));
      if (matches.length === 0) {
        await selectorRegistry.reportFailure("questionText", sel);
        continue;
      }

      let acceptedForSelector = false;
      for (const match of matches) {
        const built = buildQuestionCandidate(match as HTMLElement, "selector", sel);
        if (built.candidate) {
          selectorCandidates.push(built.candidate);
          acceptedForSelector = true;
        }
      }

      if (acceptedForSelector) {
        const best = selectorCandidates.sort((a, b) => b.score - a.score)[0];
        if (best) {
          await selectorRegistry.reportSuccess("questionText", sel);
          return expandQuestionStem(best, selectorCandidates, container);
        }
      }
      await selectorRegistry.reportFailure("questionText", sel);
    } catch (_) {}
  }

  const { candidates } = collectHeuristicQuestionCandidates(container, "container");

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return expandQuestionStem(candidates[0], candidates, container);
  }

  return "";
}

export async function extractQuestionTextFullPage(): Promise<string> {
  const { candidates } = collectHeuristicQuestionCandidates(document, "full-page");
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (best) return expandQuestionStem(best, candidates, document.body);

  return "";
}

function normalizeStatus(raw: string | null): "Correct" | "Incorrect" | "Unattempted" {
  const clean = (raw || "").trim().toLowerCase();
  if (clean === "correct") return "Correct";
  if (clean === "incorrect" || clean === "wrong") return "Incorrect";
  return "Unattempted";
}

function findStatusNearCurrentQuestion(
  container: HTMLElement | null
): "Correct" | "Incorrect" | "Unattempted" | null {
  const root: ParentNode = container || document;
  const statusRe =
    /Question\s*No[\.\s]*\d+\s*(Correct|Incorrect|Wrong|Not\s*Attempted|Unattempted|Skipped)/i;

  const selector =
    root === document ? "div, p, span, b, strong, h1, h2, h3, h4, h5, h6, td, th" : "*";
  for (const element of Array.from(root.querySelectorAll(selector))) {
    const el = element as HTMLElement;
    const text = getElementText(el);
    if (!/^Question\s*No[\.\s]*\d+/i.test(text) || !isInViewport(el)) continue;

    let cur: HTMLElement | null = el;
    for (let depth = 0; depth < 5 && cur; depth++) {
      const scopedText = getElementText(cur);
      if (scopedText.length < 500) {
        const matched = scopedText.match(statusRe);
        if (matched) return normalizeStatus(matched[1]);
      }
      cur = cur.parentElement;
    }
  }

  const fallbackText = getElementText(container || document.body);
  const fallback = fallbackText.match(statusRe);
  return fallback ? normalizeStatus(fallback[1]) : null;
}

function firstTimeMatch(text: string, labelRe: RegExp): string | null {
  const matched = text.match(labelRe);
  return matched ? matched[1] : null;
}

export function extractMetadataFromPage(container: HTMLElement | null): {
  status: "Correct" | "Incorrect" | "Unattempted";
  rawUserTime: string | null;
  rawAvgTime: string | null;
} {
  const scopedText = getElementText(container || document.body);
  const bodyText = getElementText(document.body);
  const combinedText = `${scopedText}\n${bodyText}`;

  const status = findStatusNearCurrentQuestion(container) || "Unattempted";

  const rawUserTime = firstTimeMatch(
    combinedText,
    /(?:Your|You|Time\s*Taken)[:\s]*(\d{1,2}:\d{2}(?::\d{2})?)/i
  );

  const rawAvgTime = firstTimeMatch(
    combinedText,
    /(?:Avg|Average|Avg\s*Time)[:\s]*(\d{1,2}:\d{2}(?::\d{2})?)/i
  );

  return { status, rawUserTime, rawAvgTime };
}

function findOptionWrapper(start: HTMLElement, container: HTMLElement): HTMLElement | null {
  let current: HTMLElement | null = start;
  for (let depth = 0; depth < 5 && current && current !== container; depth++) {
    const classBlob = getClassBlob(current);
    const text = getElementText(current);
    const hasInput = !!current.querySelector("input[type='radio'], input[type='checkbox']");
    const optionLike =
      /\b(option|choice|answer-option|option-item|option-row)\b/i.test(classBlob) ||
      current.getAttribute("role") === "radio" ||
      current.tagName.toLowerCase() === "label" ||
      hasInput;

    if (optionLike && text.length > 0 && text.length < 500) {
      return current;
    }
    current = current.parentElement;
  }

  return null;
}

function getOptionCandidates(container: HTMLElement, solutionContainer?: HTMLElement | null): HTMLElement[] {
  const optionSet = new Set<HTMLElement>();
  const rawMatches = Array.from(container.querySelectorAll(ANSWER_OPTION_SELECTOR));

  for (const match of rawMatches) {
    if (solutionContainer && solutionContainer.contains(match)) continue;
    const wrapper = findOptionWrapper(match as HTMLElement, container);
    if (wrapper) {
      if (solutionContainer && solutionContainer.contains(wrapper)) continue;
      optionSet.add(wrapper);
    }
  }

  const options = Array.from(optionSet).filter((candidate) => {
    const childOption = Array.from(optionSet).find(
      (other) => other !== candidate && candidate.contains(other)
    );
    return !childOption;
  });

  return options;
}

function isOptionCandidate(el: HTMLElement): boolean {
  if (!isElementVisibleForScraping(el)) return false;
  const text = getElementText(el);
  if (!text || text.length > 500) return false;
  if (isQuestionJunkText(text) || isAnsweredAccuracyBadge(text)) return false;

  const classBlob = getClassBlob(el);
  if (
    /\b(accuracy|analytics|badge|summary|filter|marks?|timer?|status|question-header|toolbar|navbar|footer|side|sidebar)\b/i.test(
      classBlob
    )
  ) {
    return false;
  }

  const hasInput =
    !!el.querySelector("input[type='radio'], input[type='checkbox']") ||
    el.matches("input[type='radio'], input[type='checkbox']");
  const hasOptionClass = /\b(option|choice|answer-option|option-item|option-row)\b/i.test(
    classBlob
  );
  const hasOptionLabel = /^[A-Da-d1-4][.):\s-]+/.test(text);
  const hasRadioRole = el.getAttribute("role") === "radio";

  return hasInput || hasOptionClass || hasOptionLabel || hasRadioRole;
}

function cleanOptionText(el: HTMLElement): string {
  const latex = htmlToLatex(el).trim();
  const raw = getElementText(el);
  const preferred = latex && !isQuestionJunkText(latex.replace(/<[^>]+>/g, " ")) ? latex : raw;
  return preferred
    .replace(/^[\u25cb\u25cf\u25ef\u25c9]\s*/, "")
    .replace(/^[A-Da-d1-4][.):\s-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractAnswers(container: HTMLElement, solutionContainer?: HTMLElement | null): {
  userAnswer: string | null;
  correctAnswer: string | null;
} {
  const result: { userAnswer: string | null; correctAnswer: string | null } = {
    userAnswer: null,
    correctAnswer: null,
  };

  const options = getOptionCandidates(container, solutionContainer).filter(isOptionCandidate);

  if (options.length < 2) return result;

  for (const opt of options) {
    const element = opt;
    const cls = (element.className || "").toLowerCase();
    let bg = "";
    try {
      bg = window.getComputedStyle(element).backgroundColor || "";
    } catch (_) {}

    const clean = cleanOptionText(element);
    if (!clean || isAnsweredAccuracyBadge(clean) || isQuestionJunkText(clean)) continue;

    const isCorrect =
      cls.includes("correct") ||
      cls.includes("right") ||
      cls.includes("success") ||
      !!element.querySelector(
        "[class*='correct'], [class*='right'], [class*='success'], .tick, .check"
      ) ||
      /rgb\((0,\s*128|40,|76,\s*175|34,\s*197|46,\s*125)/i.test(bg);

    const isSelected =
      !cls.includes("unattempted") &&
      !/not\s*attempted/i.test(getElementText(element)) &&
      (cls.includes("selected") ||
        cls.includes("attempted") ||
        cls.includes("chosen") ||
        cls.includes("user") ||
        cls.includes("marked") ||
        !!element.querySelector("input:checked, [class*='selected'], [class*='chosen']"));

    if (isCorrect) result.correctAnswer = clean;
    if (isSelected) result.userAnswer = clean;
  }

  return result;
}

export class ExtractorService {
  private static lastSuccessfulSnapshot: DOMSnapshotNode | null = null;

  /**
   * Main scraper controller. Pulls together structural layouts, passages,
   * error boundaries, and meta attributes.
   */
  public async scrapeCurrentQuestion(): Promise<Partial<Question>> {
    logger.info("EXTRACTOR", "Starting scraping sequence...");

    let container = await findVisibleQuestionContainer();

    // Self-healing recovery: if the container is not found through traditional selectors
    // but we successfully snapshotted a question container earlier, locate it using
    // our SnipCSS-inspired style fingerprint matching heuristic.
    if (!container && ExtractorService.lastSuccessfulSnapshot) {
      logger.info("EXTRACTOR", "Container missing. Attempting structural recovery from DOM style snapshot...");
      const match = DOMSnapshot.findBestMatch(ExtractorService.lastSuccessfulSnapshot, document.body);
      if (match.element && match.confidence >= 0.7) {
        container = match.element;
        logger.info("EXTRACTOR", `Style fingerprint recovery succeeded! Confidence: ${Math.round(match.confidence * 100)}%`);
      }
    }

    let questionText = "";
    let solutionContainer: HTMLElement | null = null;
    let solutionHtml = "";

    if (container) {
      solutionContainer = findSolutionContainer(container);
      if (solutionContainer) {
        logger.info("EXTRACTOR", "Found separate solution block container.");
        solutionHtml = htmlToLatex(solutionContainer);
      }
      try {
        questionText = extractQuestionTextSubtree(container, solutionContainer);
      } catch (err: any) {
        logger.warn("EXTRACTOR", "Failed subtree extraction, falling back...", err.message);
      }
      if (!questionText || questionText.trim().length < 10) {
        questionText = await extractQuestionText(container);
      }
    }

    if (!questionText) {
      questionText = await extractQuestionTextFullPage();
    }

    try {
      let extraContent = "";

      const isAlreadyScraped = (elText: string, scrapedHtml: string): boolean => {
        if (!scrapedHtml || !elText) return false;
        const cleanEl = elText.replace(/\s+/g, "").toLowerCase();
        const cleanScraped = scrapedHtml
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, "")
          .toLowerCase();
        return cleanScraped.includes(cleanEl) || cleanEl.includes(cleanScraped);
      };

      const pageTables = document.querySelectorAll("table");
      for (const tEl of Array.from(pageTables)) {
        if (isElementVisibleForScraping(tEl)) {
          if (solutionContainer && solutionContainer.contains(tEl)) continue;
          const tText = getElementText(tEl);
          if (tText.trim().length > 5) {
            const already =
              (questionText && questionText.includes("<table")) ||
              isAlreadyScraped(tText, questionText);
            if (!already) {
              const tableHtml = htmlToLatex(tEl);
              if (tableHtml && tableHtml.trim().length > 10) {
                extraContent += tableHtml + "<br/><br/>";
              }
            }
          }
        }
      }

      const passageEls = document.querySelectorAll(PASSAGE_SELECTOR);

      for (const pEl of Array.from(passageEls)) {
        if (pEl.tagName.toLowerCase() === "table") continue;

        if (isElementVisibleForScraping(pEl)) {
          if (solutionContainer && solutionContainer.contains(pEl)) continue;
          const pText = getElementText(pEl);
          if (pText.trim().length > 15) {
            const already =
              isAlreadyScraped(pText, questionText) || isAlreadyScraped(pText, extraContent);
            if (!already) {
              const passageHtml = htmlToLatex(pEl);
              if (passageHtml && passageHtml.trim().length > 10) {
                extraContent = passageHtml + "<br/><br/>" + extraContent;
              }
            }
          }
        }
      }

      if (extraContent && questionText) {
        questionText = extraContent + questionText;
      }
    } catch (err: any) {
      logger.warn("EXTRACTOR", "Failed extracting supplementary tables/passages", err.message);
    }

    const meta = extractMetadataFromPage(container);

    let userAnswer = "Not Attempted";
    let correctAnswer = "[Could not extract answer]";

    if (container) {
      const answers = extractAnswers(container, solutionContainer);
      userAnswer = answers.userAnswer || "Not Attempted";
      correctAnswer = answers.correctAnswer || "[Could not extract answer]";
    }

    const userTimeSecs = parseTimeToSeconds(meta.rawUserTime);
    const avgTimeSecs = parseTimeToSeconds(meta.rawAvgTime);
    const isCorrect = meta.status === "Correct";
    const imageNote = buildImageNote(extractQuestionImageUrls(container, solutionContainer));

    // Cache structural fingerprint snapshot for future self-healing runs
    if (container && questionText && questionText.trim().length > 10) {
      try {
        ExtractorService.lastSuccessfulSnapshot = DOMSnapshot.capture(container);
      } catch (_) {}
    }

    return {
      questionText: sanitizeHtml(questionText || "[Could not extract question text]"),
      userAnswer: sanitizeHtml(userAnswer),
      correctAnswer: sanitizeHtml(correctAnswer),
      rawUserTime: meta.rawUserTime,
      rawAvgTime: meta.rawAvgTime,
      userTimeSecs,
      avgTimeSecs,
      status: meta.status,
      speedClassification: classifySpeed(isCorrect, userTimeSecs, avgTimeSecs, meta.status),
      note: sanitizeHtml(imageNote),
      solution: solutionHtml ? sanitizeHtml(solutionHtml) : undefined,
      pageUrl: window.location.href,
      pageTitle: document.title,
    };
  }
}

export const extractorService = new ExtractorService();
