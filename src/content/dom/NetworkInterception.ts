/**
 * NetworkInterception.ts
 * Intercepts window.fetch and XMLHttpRequest responses to perform API-first extraction.
 * Injects a script into the page's execution context to intercept payloads before rendering.
 */

import { logger } from "../runtime";

export interface InterceptedQuestion {
  questionText: string;
  options: string[];
  correctAnswer?: string;
  solution?: string;
  rawPayload: any;
}

export class NetworkInterceptionService {
  private cache: Map<string, InterceptedQuestion> = new Map();

  public inject(): void {
    // Set up message listener in the content script context
    window.addEventListener("mct-network-data", (e: any) => {
      if (e.detail) {
        const { url, data } = e.detail;
        this.handleNetworkData(url, data);
      }
    });
    logger.info("NETWORK_INTERCEPT", "Registered network data listener (main world script injected via manifest).");
  }

  /**
   * Traverse incoming JSON payloads to identify and cache questions.
   */
  public handleNetworkData(url: string, data: any): void {
    logger.info("NETWORK_INTERCEPT", `Intercepted JSON payload from: ${url}`);
    try {
      this.parsePayload(data);
    } catch (err: any) {
      logger.warn("NETWORK_INTERCEPT", "Error parsing intercepted JSON payload", err.message);
    }
  }

  /**
   * Find matching cached question using normalized text comparison.
   */
  public getQuestionForText(visibleText: string): InterceptedQuestion | null {
    if (!visibleText || visibleText.length < 10) return null;
    const cleanVisible = this.normalizeText(visibleText);

    for (const cached of this.cache.values()) {
      const cleanCached = this.normalizeText(cached.questionText);
      if (
        cleanVisible.includes(cleanCached) ||
        cleanCached.includes(cleanVisible) ||
        this.levenshteinSimilarity(cleanVisible, cleanCached) >= 0.85
      ) {
        logger.info("NETWORK_INTERCEPT", "Found matching question via network cache!");
        return cached;
      }
    }
    return null;
  }

  /**
   * Clear the internal cache.
   */
  public clearCache(): void {
    this.cache.clear();
  }

  /**
   * Recursively scans payload for question shapes.
   */
  private parsePayload(node: any): void {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (const item of node) {
        this.parsePayload(item);
      }
      return;
    }

    // Check if this object represents a question
    const keys = Object.keys(node);
    const hasQuestionText = keys.some((k) => /question(?:Text|Title|Desc|Body|Html)?$/i.test(k));
    const hasOptions = keys.some((k) => /options|choices/i.test(k));

    if (hasQuestionText && hasOptions) {
      const qTextKey = keys.find((k) => /question(?:Text|Title|Desc|Body|Html)?$/i.test(k))!;
      const optsKey = keys.find((k) => /options|choices/i.test(k))!;

      const rawText = String(node[qTextKey] || "");
      const rawOptions = node[optsKey];

      if (rawText && Array.isArray(rawOptions)) {
        const questionText = this.stripHtml(rawText);
        const options = rawOptions.map((o: any) => {
          if (typeof o === "string") return this.stripHtml(o);
          if (o && typeof o === "object") {
            const optTextKey = Object.keys(o).find((k) => /text|title|value|desc|option/i.test(k));
            if (optTextKey) return this.stripHtml(String(o[optTextKey]));
          }
          return String(o);
        });

        // Try to locate answers or explanations
        let correctAnswer: string | undefined;
        let solution: string | undefined;

        const solKey = keys.find((k) => /solution|explanation|explanationHtml|solHtml/i.test(k));
        if (solKey) {
          solution = String(node[solKey]);
        }

        const ansKey = keys.find((k) => /correctAnswer|correctOption|answerIndex|ans/i.test(k));
        if (ansKey) {
          const val = node[ansKey];
          if (typeof val === "number" && options[val]) {
            correctAnswer = options[val];
          } else if (typeof val === "string") {
            correctAnswer = this.stripHtml(val);
          }
        }

        const cacheKey = this.normalizeText(questionText);
        if (cacheKey.length > 5 && !this.cache.has(cacheKey)) {
          this.cache.set(cacheKey, {
            questionText,
            options,
            correctAnswer,
            solution,
            rawPayload: node,
          });
          logger.info("NETWORK_INTERCEPT", `Cached question: "${questionText.substring(0, 40)}..."`);
        }
      }
    }

    // Traverse sub-nodes
    for (const key of keys) {
      const val = node[key];
      if (val && typeof val === "object") {
        this.parsePayload(val);
      }
    }
  }

  private stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, "").trim();
  }

  private normalizeText(str: string): string {
    return str
      .replace(/<[^>]+>/g, "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toLowerCase();
  }

  private levenshteinSimilarity(s1: string, s2: string): number {
    if (s1 === s2) return 1.0;
    const len1 = s1.length;
    const len2 = s2.length;
    if (len1 === 0) return 0.0;
    if (len2 === 0) return 0.0;

    const matrix: number[][] = [];
    for (let i = 0; i <= len1; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= len2; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1, // deletion
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j - 1] + cost // substitution
        );
      }
    }

    const distance = matrix[len1][len2];
    return 1.0 - distance / Math.max(len1, len2);
  }
}

export const networkInterceptionService = new NetworkInterceptionService();
