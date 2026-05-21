/**
 * DOMObservationService.ts
 * Throttled, batched MutationObserver service that suppresses recursive triggers
 * from the extension's own overlays/styling updates.
 */

import { logger } from "../runtime";

export class DOMObservationService {
  private observer: MutationObserver | null = null;
  private autoScrapeEnabled = true;
  private lastScrapedText: string | null = null;
  private scrapeCallback: (() => Promise<any>) | null = null;
  private isProcessing = false;
  private pendingMutationCheck = false;
  private animationFrameId: number | null = null;

  constructor() {
    this.loadSettings();
  }

  private loadSettings(): void {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.storage) {
      chrome.runtime.sendMessage({ action: "GET_SETTINGS" }, (response) => {
        if (response?.success && response.settings) {
          this.autoScrapeEnabled = !!response.settings.autoScrapeEnabled;
          logger.info("DOM_OBSERVER", `Auto-scrape status: ${this.autoScrapeEnabled}`);
        }
      });

      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.mct_settings) {
          const newVal = changes.mct_settings.newValue;
          if (newVal && newVal.autoScrapeEnabled !== undefined) {
            this.autoScrapeEnabled = !!newVal.autoScrapeEnabled;
            logger.info("DOM_OBSERVER", `Auto-scrape dynamic status: ${this.autoScrapeEnabled}`);
          }
        }
      });
    }
  }

  private isAutoScrapeContext(): boolean {
    const host = window.location.hostname.toLowerCase();
    if (!host.endsWith("testbook.com")) return false;

    const url = window.location.href.toLowerCase();
    const hasReviewUrl = /review|analysis|solution|result|attempted|question/.test(url);
    if (hasReviewUrl) return true;

    // Fallback: only read innerText (forces reflow) if URL does not match review keywords
    if (!document.body) return false;
    try {
      const visibleText = (document.body.innerText || "").toLowerCase().slice(0, 4000);
      const hasReviewSignals =
        visibleText.includes("question no") &&
        (visibleText.includes("correct answer") ||
          visibleText.includes("your time") ||
          visibleText.includes("avg") ||
          visibleText.includes("incorrect") ||
          visibleText.includes("not attempted"));

      return hasReviewSignals;
    } catch (_) {
      return false;
    }
  }

  /**
   * Safe check to see if a node belongs to our extension UI elements to avoid recursive loops.
   */
  private shouldIgnoreNode(node: Node | null): boolean {
    if (!node) return false;
    
    let current: Node | null = node;
    while (current) {
      if (current instanceof Element) {
        if (
          current.hasAttribute("data-mct-ignore") ||
          current.id?.startsWith("mct-") ||
          current.className?.includes("mct-")
        ) {
          return true;
        }
      }
      current = current.parentNode;
    }
    return false;
  }

  /**
   * Starts DOM observation with mutation batching and suppression logic.
   */
  public startObserving(callback: () => Promise<any>): void {
    if (this.observer) return;
    this.scrapeCallback = callback;

    logger.info("DOM_OBSERVER", "Starting high-performance DOM mutation observer...");

    const executeScrape = async () => {
      if (!this.autoScrapeEnabled || !this.isAutoScrapeContext() || !this.scrapeCallback) {
        this.isProcessing = false;
        return;
      }

      try {
        const partialData = await this.scrapeCallback();
        const text = partialData.questionText || "";

        if (!text || text.includes("[Could not extract question")) {
          this.isProcessing = false;
          return;
        }

        if (this.lastScrapedText === text) {
          this.isProcessing = false;
          return;
        }

        this.lastScrapedText = text;

        if (typeof chrome !== "undefined" && chrome.runtime) {
          chrome.runtime.sendMessage(
            {
              action: "SAVE_QUESTION",
              payload: partialData,
            },
            (response) => {
              if (response?.success) {
                logger.info("DOM_OBSERVER", `Auto-scraped and saved question: ${response.question.id}`);
              }
            }
          );
        }
      } catch (err: any) {
        logger.debug("DOM_OBSERVER", "Silent check: question incomplete or loading", err.message);
      } finally {
        this.isProcessing = false;
      }
    };

    const processPending = () => {
      if (!this.pendingMutationCheck) return;
      this.pendingMutationCheck = false;
      
      if (this.isProcessing) return;
      this.isProcessing = true;

      // Use requestIdleCallback or requestAnimationFrame for layout performance
      if (typeof requestIdleCallback !== "undefined") {
        requestIdleCallback(() => executeScrape(), { timeout: 100 });
      } else {
        setTimeout(executeScrape, 50);
      }
    };

    this.observer = new MutationObserver((mutations) => {
      let shouldCheck = false;

      for (const mut of mutations) {
        // Suppress mutations triggered by our own overlays or style collectors
        if (this.shouldIgnoreNode(mut.target)) {
          continue;
        }

        // Check if any added/removed nodes are ours
        let hasMctNode = false;
        if (mut.addedNodes) {
          for (let i = 0; i < mut.addedNodes.length; i++) {
            if (this.shouldIgnoreNode(mut.addedNodes[i])) {
              hasMctNode = true;
              break;
            }
          }
        }
        if (hasMctNode) continue;

        if (
          mut.type === "childList" ||
          (mut.type === "attributes" &&
            mut.attributeName &&
            /class|id|checked|active|selected|correct|incorrect/i.test(mut.attributeName))
        ) {
          shouldCheck = true;
          break;
        }
      }

      if (shouldCheck) {
        this.pendingMutationCheck = true;
        if (this.animationFrameId === null) {
          this.animationFrameId = requestAnimationFrame(() => {
            this.animationFrameId = null;
            processPending();
          });
        }
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "id", "checked", "style"],
    });
  }

  /**
   * Stops DOM observation and cancels scheduled frame requests.
   */
  public stopObserving(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
      if (this.animationFrameId !== null) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      logger.info("DOM_OBSERVER", "DOM mutation observer disconnected.");
    }
  }
}

export const domObservationService = new DOMObservationService();
export const domMutationEngine = domObservationService; // Export as compat alias
