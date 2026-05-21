/**
 * FingerprintStore.ts
 * Self-learning structural DOM fingerprint store.
 * Helps locate elements when CSS class/id selectors break due to site updates.
 */

import { logger } from "../runtime";
import { getDepth } from "./HeuristicMatcher";

export interface DOMFingerprint {
  tagName: string;
  className: string;
  depth: number;
  siblingIndex: number;
  precedingSiblingTags: string[];
  succeedingSiblingTags: string[];
  parentPattern: string; // e.g. "DIV > SECTION > ARTICLE"
  cssHash: string; // Hash/string of style characteristics
  relativeViewportRank: number; // Viewport ranking index
}

export class FingerprintStore {
  private STORAGE_KEY = "mct_dom_fingerprints";
  private store: Record<string, DOMFingerprint> = {};

  constructor() {
    this.loadStore();
  }

  private loadStore(): void {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([this.STORAGE_KEY], (result) => {
        if (result[this.STORAGE_KEY]) {
          this.store = result[this.STORAGE_KEY];
          logger.info("FINGERPRINT", `Loaded ${Object.keys(this.store).length} layout fingerprints.`);
        }
      });
    }
  }

  private saveStore(): void {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [this.STORAGE_KEY]: this.store });
    }
  }

  /**
   * Generates a structural fingerprint for a given DOM element.
   */
  public generateFingerprint(el: HTMLElement): DOMFingerprint {
    const parentPattern: string[] = [];
    let parent = el.parentElement;
    for (let i = 0; i < 3 && parent; i++) {
      parentPattern.push(parent.tagName.toUpperCase());
      parent = parent.parentElement;
    }

    const preceding: string[] = [];
    let prev = el.previousElementSibling;
    while (prev) {
      preceding.push(prev.tagName.toLowerCase());
      prev = prev.previousElementSibling;
    }

    const succeeding: string[] = [];
    let next = el.nextElementSibling;
    while (next) {
      succeeding.push(next.tagName.toLowerCase());
      next = next.nextElementSibling;
    }

    // Capture styling signatures
    let cssHash = "";
    try {
      const style = window.getComputedStyle(el);
      cssHash = [
        style.display,
        style.position,
        style.fontSize,
        style.fontWeight,
        style.padding,
        style.margin,
        style.borderStyle,
        style.boxSizing
      ].join("|");
    } catch (_) {}

    // Viewport rank (index among same tag elements in viewport)
    let relativeViewportRank = 0;
    const sameTagInViewport = Array.from(document.querySelectorAll(el.tagName)).filter((node) => {
      const r = node.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0 && r.height > 0;
    });
    relativeViewportRank = sameTagInViewport.indexOf(el);

    // Calculate sibling index
    let siblingIndex = 0;
    let siblingNode = el.previousElementSibling;
    while (siblingNode) {
      siblingIndex++;
      siblingNode = siblingNode.previousElementSibling;
    }

    return {
      tagName: el.tagName.toUpperCase(),
      className: typeof el.className === "string" ? el.className : "",
      depth: getDepth(el),
      siblingIndex,
      precedingSiblingTags: preceding.slice(0, 5),
      succeedingSiblingTags: succeeding.slice(0, 5),
      parentPattern: parentPattern.join(" > "),
      cssHash,
      relativeViewportRank
    };
  }

  /**
   * Registers or updates an element's fingerprint in the store.
   */
  public async learnFingerprint(key: string, el: HTMLElement): Promise<void> {
    const fingerprint = this.generateFingerprint(el);
    this.store[key] = fingerprint;
    this.saveStore();
    logger.info("FINGERPRINT", `Learned/updated fingerprint for: ${key}`);
  }

  /**
   * Computes the structural similarity score between a candidate element and a recorded fingerprint.
   * Score ranges from 0 to 100.
   */
  public calculateSimilarity(el: HTMLElement, ref: DOMFingerprint): number {
    if (el.tagName.toUpperCase() !== ref.tagName) {
      return 0; // Tags must match
    }

    let score = 0;

    // 1. Parent pattern match (up to 30 points)
    const currentFingerprint = this.generateFingerprint(el);
    if (currentFingerprint.parentPattern === ref.parentPattern) {
      score += 30;
    } else {
      const refParents = ref.parentPattern.split(" > ");
      const curParents = currentFingerprint.parentPattern.split(" > ");
      let parentMatches = 0;
      for (let i = 0; i < Math.min(refParents.length, curParents.length); i++) {
        if (refParents[i] === curParents[i]) parentMatches++;
      }
      score += parentMatches * 10;
    }

    // 2. Depth comparison (up to 20 points)
    const depthDiff = Math.abs(currentFingerprint.depth - ref.depth);
    if (depthDiff === 0) score += 20;
    else if (depthDiff === 1) score += 10;

    // 3. Sibling structural match (up to 20 points)
    if (currentFingerprint.siblingIndex === ref.siblingIndex) score += 10;
    
    let siblingTagMatches = 0;
    for (let i = 0; i < Math.min(currentFingerprint.precedingSiblingTags.length, ref.precedingSiblingTags.length); i++) {
      if (currentFingerprint.precedingSiblingTags[i] === ref.precedingSiblingTags[i]) siblingTagMatches++;
    }
    score += (siblingTagMatches / Math.max(ref.precedingSiblingTags.length, 1)) * 10;

    // 4. CSS variables/hash match (up to 15 points)
    if (currentFingerprint.cssHash === ref.cssHash) {
      score += 15;
    }

    // 5. Viewport rank similarity (up to 15 points)
    const rankDiff = Math.abs(currentFingerprint.relativeViewportRank - ref.relativeViewportRank);
    if (rankDiff === 0) score += 15;
    else if (rankDiff === 1) score += 5;

    return score;
  }

  /**
   * Search page elements and find the single best candidate matching a recorded fingerprint.
   * Only returns the match if it has a high confidence score (> 70).
   */
  public findBestMatch(key: string): HTMLElement | null {
    const ref = this.store[key];
    if (!ref) {
      logger.debug("FINGERPRINT", `No recorded fingerprint found for: ${key}`);
      return null;
    }

    // Gather all candidate elements on the page with matching tag name
    const candidates = Array.from(document.querySelectorAll(ref.tagName)) as HTMLElement[];
    let bestEl: HTMLElement | null = null;
    let bestScore = 0;

    for (const el of candidates) {
      const score = this.calculateSimilarity(el, ref);
      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    if (bestScore >= 70 && bestEl) {
      logger.info("FINGERPRINT", `Self-healed element '${key}' using fingerprint matching (Score: ${bestScore}/100)`);
      return bestEl;
    }

    logger.warn("FINGERPRINT", `Fingerprint lookup failed for '${key}'. Best score was ${bestScore}/100.`);
    return null;
  }
}

export const fingerprintStore = new FingerprintStore();
