/**
 * SelectorRegistry.ts — Enterprise-grade resilient selector weights manager
 * Decouples CSS selector queries and fallback weights from direct logic and maintains accuracy history.
 */

import { logger } from "../runtime";
import { SelectorWeight } from "../../common/types";

interface Registry {
  [category: string]: string[];
}

const DEFAULT_REGISTRY: Registry = {
  questionContainer: [
    ".question-container",
    ".ques-container",
    ".question-section",
    ".question-block",
    ".test-question",
    ".ques-box",
  ],
  questionText: [
    ".question-content",
    ".question-text",
    ".ques-content",
    ".ques-text",
    ".q-content",
    ".q-text",
    ".question-txt",
    ".question-html",
    ".question-body",
    ".question-stem",
  ],
  optionItem: [
    ".option-item",
    ".option",
    ".option-row",
    ".answer-option",
    ".choice-item",
    "[class*='option-item']",
    "[class*='option']",
    "[class*='Option']",
  ],
};

const STORAGE_KEY_REGISTRY = "mct_selector_weights";

export class SelectorRegistry {
  private weights: { [category: string]: SelectorWeight[] } = {};
  private loaded = false;
  private loadPromise: Promise<void> | null = null;

  constructor() {
    this.loadPromise = this.loadRegistry();
  }

  /**
   * Loads weight records from chrome.storage.local or initializes with default values.
   */
  private async loadRegistry(): Promise<void> {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
      this.initDefaultWeights();
      this.loaded = true;
      return;
    }

    return new Promise<void>((resolve) => {
      chrome.storage.local.get([STORAGE_KEY_REGISTRY], (result) => {
        if (result && result[STORAGE_KEY_REGISTRY]) {
          this.weights = result[STORAGE_KEY_REGISTRY];
          logger.info("SELECTORS", "Loaded dynamic selector weights from storage");
        } else {
          this.initDefaultWeights();
          this.saveRegistry();
        }
        this.loaded = true;
        resolve();
      });
    });
  }

  private async ensureRegistryLoaded(): Promise<void> {
    if (this.loaded) return;
    if (!this.loadPromise) {
      this.loadPromise = this.loadRegistry();
    }
    await this.loadPromise;
  }

  private initDefaultWeights(): void {
    for (const [category, selectors] of Object.entries(DEFAULT_REGISTRY)) {
      this.weights[category] = selectors.map((sel) => ({
        selector: sel,
        successCount: 0,
        failCount: 0,
        confidence: 1.0,
      }));
    }
  }

  private async saveRegistry(): Promise<void> {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [STORAGE_KEY_REGISTRY]: this.weights });
    }
  }

  /**
   * Returns selectors for a category sorted descending by their confidence score.
   */
  public async getSelectors(category: string): Promise<string[]> {
    await this.ensureRegistryLoaded();
    const list = this.weights[category] || [];
    return [...list]
      .sort((a, b) => b.confidence - a.confidence || b.successCount - a.successCount)
      .map((w) => w.selector);
  }

  /**
   * Reports a selector successfully retrieved an element.
   */
  public async reportSuccess(category: string, selector: string): Promise<void> {
    await this.ensureRegistryLoaded();
    if (!this.weights[category]) this.weights[category] = [];

    let record = this.weights[category].find((w) => w.selector === selector);
    if (!record) {
      record = { selector, successCount: 0, failCount: 0, confidence: 1.0 };
      this.weights[category].push(record);
    }

    record.successCount++;
    const total = record.successCount + record.failCount;
    record.confidence = Number((record.successCount / total).toFixed(2));

    logger.debug(
      "SELECTORS",
      `Selector success reported for [${category}]: ${selector} (Confidence: ${record.confidence})`
    );
    await this.saveRegistry();
  }

  /**
   * Reports a selector failed to match.
   */
  public async reportFailure(category: string, selector: string): Promise<void> {
    await this.ensureRegistryLoaded();
    if (!this.weights[category]) this.weights[category] = [];

    let record = this.weights[category].find((w) => w.selector === selector);
    if (!record) {
      record = { selector, successCount: 0, failCount: 0, confidence: 1.0 };
      this.weights[category].push(record);
    }

    record.failCount++;
    const total = record.successCount + record.failCount;
    record.confidence = Number((record.successCount / total).toFixed(2));

    logger.debug(
      "SELECTORS",
      `Selector failure reported for [${category}]: ${selector} (Confidence: ${record.confidence})`
    );
    await this.saveRegistry();
  }

  /**
   * Rates a candidate DOM element with a confidence score based on structural heuristics.
   */
  public scoreElement(el: HTMLElement, category: string): number {
    let score = 0;
    const txt = ((el.innerText || el.textContent || "") as string).replace(/\s+/g, " ").trim();
    const classBlob =
      `${typeof el.className === "string" ? el.className : ""} ${el.getAttribute("aria-label") || ""} ${
        el.getAttribute("title") || ""
      }`.toLowerCase();

    if (category === "questionText") {
      const hasQWords =
        /\b(evaluate|find|calculate|simplify|solve|determine|arrange|what|which|how|if the)\b/i.test(
          txt
        );
      const hasMathSymbol = /[÷×+\-=<>√%]/.test(txt) || txt.includes("\\frac") || txt.includes("$");
      const goodLength = txt.length >= 20 && txt.length <= 1500;
      const isAccuracyBadge =
        /^\d+%?\s*answered\b/i.test(txt) || /\banswered\s+correctly\b/i.test(txt);
      const hasEquationSignal =
        !isAccuracyBadge &&
        (/[+\-=<>?]/.test(txt) ||
          /[\u00f7\u00d7\u221a]/.test(txt) ||
          /\\frac\{|(?:^|\D)\d+\s*\/\s*\d+(?:\D|$)/.test(txt) ||
          /\\(?:sqrt|sum|int|times|div|le|ge|angle)\b/.test(txt));

      if (hasQWords) score += 50;
      if (hasMathSymbol) score += 30;
      if (hasEquationSignal) score += 25;
      if (goodLength) score += 20;
      if (/[?=]/.test(txt) && (hasQWords || hasEquationSignal)) score += 15;

      if (
        isAccuracyBadge ||
        /^(question\s*no|marks?\b|your\b|you\b|avg\b|average\b|correct$|incorrect$|wrong$|not\s*attempted|unattempted|skipped|view\s*solution|re-attempt|previous|next|summary|sections?|question\s*paper|analytics|filter)/i.test(
          txt
        ) ||
        /^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)
      ) {
        score -= 120;
      }

      if (
        /\b(accuracy|analytics|badge|chip|pill|marks?|time|timer|summary|filter|attempt|attempted|unattempted|skipped|status|score|toolbar|navbar|footer|header|panel|side|sidebar)\b/i.test(
          `${classBlob} ${txt.toLowerCase()}`
        )
      ) {
        score -= 80;
      }

      if (
        el.closest(
          "button, nav, [class*='option'], [class*='Option'], [class*='nav'], table, tr, td, th"
        )
      ) {
        score -= 60;
      }
    } else if (category === "optionItem") {
      const hasOptionLabel = /^[A-Da-d1-4][.):\s]+/.test(txt);
      const optionInside = el.querySelectorAll("input[type='radio'], input[type='checkbox']");

      if (hasOptionLabel) score += 40;
      if (optionInside.length > 0) score += 30;

      const rect = el.getBoundingClientRect();
      if (rect.height > 15 && rect.height < 150) score += 20;
    }

    return score;
  }
}

export const selectorRegistry = new SelectorRegistry();
export const selectorEngine = selectorRegistry; // Compatibility alias
