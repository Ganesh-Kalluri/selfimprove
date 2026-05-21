/**
 * QuestionExtractionService.ts
 * Multi-stage hybrid extraction pipeline combining:
 * Selector matching -> Structural fingerprint match -> Semantic scoring -> Visual/CSS analysis -> Weighted consolidation -> Fallbacks.
 * Employs SmartCache via DOM viewport structure hashing.
 */

import { logger, sanitizeHtml } from "../runtime";
import { selectorRegistry } from "./SelectorRegistry";
import { fingerprintStore } from "./FingerprintStore";
import { htmlToLatex } from "../parser";
import {
  getElementText,
  getClassBlob,
  isInViewport,
  isElementVisibleForScraping,
  findVisibleQuestionContainer,
  findCurrentQuestionHeader,
  collectHeuristicQuestionCandidates,
  QuestionCandidate,
  QuestionCandidateDiagnostic
} from "./HeuristicMatcher";
import { VisibilityAnalyzer } from "./VisibilityAnalyzer";
import { LayoutGraph } from "./LayoutGraph";
import { Question } from "../../common/types";
import { networkInterceptionService } from "../dom/NetworkInterception";

// Re-use helpers from ExtractorService for compat/consistency
import {
  classifySpeed,
  parseTimeToSeconds,
  extractQuestionTextSubtree,
  extractQuestionText,
  extractQuestionTextFullPage,
  extractMetadataFromPage,
  extractAnswers,
  extractQuestionImageUrls,
  buildImageNote
} from "./ExtractorService";

export class QuestionExtractionService {
  private lastCacheHash = "";
  private cachedQuestion: Partial<Question> | null = null;

  /**
   * Computes a structural hash of the current viewport content.
   */
  private computeViewportHash(): string {
    try {
      const walker = document.createTreeWalker(
        document.body || document.documentElement,
        NodeFilter.SHOW_ELEMENT,
        {
          acceptNode(node) {
            return isInViewport(node as Element) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
          }
        }
      );

      const parts: string[] = [];
      let count = 0;
      let node = walker.nextNode() as HTMLElement | null;
      while (node && count < 50) {
        let text = "";
        if (node.children.length < 5) {
          text = node.textContent ? node.textContent.trim().slice(0, 50) : "";
        }
        parts.push(`${node.tagName}:${node.className}:${text}`);
        count++;
        node = walker.nextNode() as HTMLElement | null;
      }

      const rawString = parts.join("|");
      let hash = 0;
      for (let i = 0; i < rawString.length; i++) {
        hash = (hash << 5) - hash + rawString.charCodeAt(i);
        hash |= 0;
      }
      return hash.toString();
    } catch (_) {
      return String(Date.now()); // Fallback to disable cache
    }
  }

  /**
   * Main pipeline runner. Runs multi-stage matching.
   */
  public async extract(): Promise<Partial<Question>> {
    // 0. SmartCache check
    const currentHash = this.computeViewportHash();
    if (
      this.lastCacheHash === currentHash &&
      this.cachedQuestion &&
      this.cachedQuestion.pageUrl === window.location.href
    ) {
      logger.info("HYBRID_EXTRACTOR", "Serving scraped question from SmartCache");
      return this.cachedQuestion;
    }

    logger.info("HYBRID_EXTRACTOR", "Executing multi-stage extraction pipeline...");
    const startTime = performance.now();

    // Stage 1 & 2: Locate container (Selector + Fingerprints)
    let container = await this.locateContainerPipeline();

    // Stage 3 & 4 & 5: Process and consolidate
    let questionText = "";
    let solutionHtml = "";
    let solutionContainer: HTMLElement | null = null;

    if (container) {
      // Find solution block
      solutionContainer = this.findSolutionContainer(container);
      if (solutionContainer) {
        solutionHtml = htmlToLatex(solutionContainer);
      }

      // Extract stem content
      try {
        questionText = extractQuestionTextSubtree(container, solutionContainer);
      } catch (err: any) {
        logger.warn("HYBRID_EXTRACTOR", "Subtree extraction failed, falling back...", err.message);
      }

      if (!questionText || questionText.trim().length < 10) {
        questionText = await extractQuestionText(container);
      }
    }

    // Stage 6: AI / Topological Fallbacks
    if (!questionText) {
      logger.warn("HYBRID_EXTRACTOR", "Standard extraction failed. Running full page fallback...");
      questionText = await extractQuestionTextFullPage();
    }

    // Network Interception override/supplement
    const pageText = document.body ? document.body.innerText : "";
    const networkMatch = networkInterceptionService.getQuestionForText(questionText || pageText);
    if (networkMatch) {
      logger.info("HYBRID_EXTRACTOR", "Enriching extraction with API-first network interception cache");
      if (!questionText || questionText.trim().length < 10) {
        questionText = networkMatch.questionText;
      }
      if (networkMatch.solution && (!solutionHtml || solutionHtml.length < 10)) {
        solutionHtml = networkMatch.solution;
      }
    }

    // Supplementary tables & passages
    try {
      const extraContent = this.extractSupplements(solutionContainer, questionText);
      if (extraContent) {
        questionText = extraContent + questionText;
      }
    } catch (_) {}

    // Extract meta, answers, timings
    const meta = extractMetadataFromPage(container);
    let userAnswer = "Not Attempted";
    let correctAnswer = "[Could not extract answer]";

    if (container) {
      const answers = extractAnswers(container, solutionContainer);
      userAnswer = answers.userAnswer || "Not Attempted";
      correctAnswer = answers.correctAnswer || "[Could not extract answer]";
    }

    if (networkMatch) {
      if (networkMatch.correctAnswer && (!correctAnswer || correctAnswer.startsWith("[Could not"))) {
        correctAnswer = networkMatch.correctAnswer;
      }
    }

    const userTimeSecs = parseTimeToSeconds(meta.rawUserTime);
    const avgTimeSecs = parseTimeToSeconds(meta.rawAvgTime);
    const isCorrect = meta.status === "Correct";
    const imageUrls = extractQuestionImageUrls(container, solutionContainer);
    const imageNote = buildImageNote(imageUrls);

    // Save/Update fingerprint for the found container
    if (container && questionText && questionText.trim().length > 10) {
      try {
        await fingerprintStore.learnFingerprint("last_question_container", container);
      } catch (_) {}
    }

    const result: Partial<Question> = {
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

    // Update Cache
    this.lastCacheHash = currentHash;
    this.cachedQuestion = result;

    const duration = performance.now() - startTime;
    logger.info("HYBRID_EXTRACTOR", `Extraction pipeline complete in ${duration.toFixed(1)}ms`);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("mct-extraction-complete", {
        detail: { latency: duration }
      }));
    }

    return result;
  }

  /**
   * Container Location Pipeline (Selector Extraction -> Structural Fingerprint Matching)
   */
  private async locateContainerPipeline(): Promise<HTMLElement | null> {
    // 1. Selector Extraction
    let container = await findVisibleQuestionContainer();
    if (container) {
      logger.info("HYBRID_EXTRACTOR", "Located container using Selector Registry");
      return container;
    }

    // 2. Structural Fingerprint Matching (Self-healing recovery)
    logger.info("HYBRID_EXTRACTOR", "Selector matching failed. Querying Fingerprint Store...");
    const matchedEl = fingerprintStore.findBestMatch("last_question_container");
    if (matchedEl) {
      logger.info("HYBRID_EXTRACTOR", "Located container via Structural Fingerprint Match");
      return matchedEl;
    }

    return null;
  }

  /**
   * Locate solution container helper.
   */
  private findSolutionContainer(container: HTMLElement): HTMLElement | null {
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

    return null;
  }

  /**
   * Extracts supplementary tables/passages.
   */
  private extractSupplements(solutionContainer: HTMLElement | null, questionText: string): string {
    let extraContent = "";
    const isAlreadyScraped = (elText: string, scrapedHtml: string): boolean => {
      if (!scrapedHtml || !elText) return false;
      const cleanEl = elText.replace(/\s+/g, "").toLowerCase();
      const cleanScraped = scrapedHtml.replace(/<[^>]+>/g, "").replace(/\s+/g, "").toLowerCase();
      return cleanScraped.includes(cleanEl) || cleanEl.includes(cleanScraped);
    };

    // Extract visible tables
    const pageTables = document.querySelectorAll("table");
    for (const tEl of Array.from(pageTables)) {
      if (isElementVisibleForScraping(tEl)) {
        if (solutionContainer && solutionContainer.contains(tEl)) continue;
        const tText = getElementText(tEl);
        if (tText.trim().length > 5) {
          const already = (questionText && questionText.includes("<table")) || isAlreadyScraped(tText, questionText);
          if (!already) {
            const tableHtml = htmlToLatex(tEl);
            if (tableHtml && tableHtml.trim().length > 10) {
              extraContent += tableHtml + "<br/><br/>";
            }
          }
        }
      }
    }

    // Extract passages
    const PASSAGE_SELECTOR =
      ".question-passage, .passage-container, .passage-content, .passage-text, .ques-passage, .comp-passage, .instruction-text, .instruction-content, .direction-text, .direction-container, [class*='passage'], [class*='instruction'], [class*='direction']";
    const passageEls = document.querySelectorAll(PASSAGE_SELECTOR);
    for (const pEl of Array.from(passageEls)) {
      if (pEl.tagName.toLowerCase() === "table") continue;
      if (isElementVisibleForScraping(pEl)) {
        if (solutionContainer && solutionContainer.contains(pEl)) continue;
        const pText = getElementText(pEl);
        if (pText.trim().length > 15) {
          const already = isAlreadyScraped(pText, questionText) || isAlreadyScraped(pText, extraContent);
          if (!already) {
            const passageHtml = htmlToLatex(pEl);
            if (passageHtml && passageHtml.trim().length > 10) {
              extraContent = passageHtml + "<br/><br/>" + extraContent;
            }
          }
        }
      }
    }

    return extraContent;
  }
}

export const questionExtractionService = new QuestionExtractionService();
export const scrapeCurrentQuestion = () => questionExtractionService.extract();
export { classifySpeed, parseTimeToSeconds } from "./ExtractorService";
export { getQuestionCandidateDiagnostics } from "./HeuristicMatcher";
