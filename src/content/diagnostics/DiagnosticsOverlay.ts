/**
 * DiagnosticsOverlay.ts
 * Implements the Diagnostics Overlay UI for the hybrid extraction engine.
 * Displays candidate scores, structural trees, telemetry (latency, DOM size, mutations),
 * and selector troubleshooting tools. Avoids mutating parent styles.
 */

import { logger } from "../runtime";
import { collectHeuristicQuestionCandidates } from "../extractor/HeuristicMatcher";
import { selectorRegistry } from "../extractor/SelectorRegistry";

export class DiagnosticsOverlay {
  private container: HTMLDivElement | null = null;
  private isExpanded = false;
  private highlightBox: HTMLDivElement | null = null;
  private mutationCount = 0;
  private lastLatency = 0;
  private domSize = 0;

  constructor() {
    this.domSize = document.getElementsByTagName("*").length;
    this.setupListeners();
  }

  /**
   * Initialize and render the overlay badge/sidebar.
   */
  public render(): void {
    if (document.getElementById("mct-diagnostics-root")) return;

    // Root element
    const root = document.createElement("div");
    root.id = "mct-diagnostics-root";
    root.setAttribute("data-mct-ignore", "true");
    
    // Inject styling
    const style = document.createElement("style");
    style.setAttribute("data-mct-ignore", "true");
    style.textContent = `
      #mct-diagnostics-root {
        position: fixed;
        top: 0;
        right: 0;
        z-index: 2147483647;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        color: #e2e8f0;
      }
      .mct-badge {
        position: fixed;
        right: 15px;
        bottom: 15px;
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: linear-gradient(135deg, #6366f1, #a855f7);
        box-shadow: 0 4px 20px rgba(124, 58, 237, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        z-index: 2147483647;
        border: 2px solid rgba(255, 255, 255, 0.1);
      }
      .mct-badge:hover {
        transform: scale(1.1) rotate(15deg);
        box-shadow: 0 6px 24px rgba(124, 58, 237, 0.6);
      }
      .mct-badge svg {
        width: 24px;
        height: 24px;
        fill: #ffffff;
      }
      .mct-sidebar {
        position: fixed;
        top: 0;
        right: -360px;
        width: 340px;
        height: 100vh;
        background: rgba(15, 23, 42, 0.85);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        box-shadow: -10px 0 30px rgba(0, 0, 0, 0.5);
        border-left: 1px solid rgba(255, 255, 255, 0.1);
        transition: right 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        display: flex;
        flex-direction: column;
        z-index: 2147483646;
      }
      .mct-sidebar.open {
        right: 0;
      }
      .mct-header {
        padding: 20px;
        background: linear-gradient(90deg, rgba(99, 102, 241, 0.15), rgba(168, 85, 247, 0.15));
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .mct-title {
        font-size: 16px;
        font-weight: 700;
        background: linear-gradient(90deg, #818cf8, #c084fc);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
      }
      .mct-close-btn {
        background: none;
        border: none;
        color: #94a3b8;
        font-size: 20px;
        cursor: pointer;
        padding: 5px;
      }
      .mct-close-btn:hover {
        color: #f1f5f9;
      }
      .mct-content {
        padding: 20px;
        flex: 1;
        overflow-y: auto;
        font-size: 13px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .mct-section {
        background: rgba(30, 41, 59, 0.4);
        border-radius: 8px;
        padding: 12px;
        border: 1px solid rgba(255, 255, 255, 0.05);
      }
      .mct-section-title {
        font-weight: 600;
        color: #f1f5f9;
        margin-bottom: 10px;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        padding-bottom: 6px;
      }
      .mct-grid-telemetry {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
      }
      .mct-metric {
        display: flex;
        flex-direction: column;
      }
      .mct-metric-label {
        font-size: 11px;
        color: #64748b;
      }
      .mct-metric-value {
        font-size: 14px;
        font-weight: 600;
        color: #38bdf8;
      }
      .mct-candidate-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 8px;
        border-radius: 4px;
        margin-bottom: 4px;
        cursor: pointer;
        background: rgba(255, 255, 255, 0.02);
        transition: background 0.2s;
        border-left: 3px solid transparent;
      }
      .mct-candidate-item:hover {
        background: rgba(255, 255, 255, 0.05);
      }
      .mct-candidate-item.selected {
        border-left-color: #10b981;
        background: rgba(16, 185, 129, 0.1);
      }
      .mct-score-badge {
        background: rgba(56, 189, 248, 0.15);
        color: #38bdf8;
        padding: 2px 6px;
        border-radius: 10px;
        font-size: 10px;
        font-weight: bold;
      }
      .mct-input-group {
        display: flex;
        gap: 6px;
        margin-top: 10px;
      }
      .mct-input {
        flex: 1;
        background: #0f172a;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 4px;
        color: #f1f5f9;
        padding: 6px 10px;
        font-size: 12px;
      }
      .mct-btn {
        background: linear-gradient(90deg, #6366f1, #a855f7);
        border: none;
        border-radius: 4px;
        color: white;
        padding: 6px 12px;
        cursor: pointer;
        font-weight: 600;
        font-size: 12px;
        transition: opacity 0.2s;
      }
      .mct-btn:hover {
        opacity: 0.9;
      }
      .mct-highlight-overlay {
        position: absolute;
        background: rgba(99, 102, 241, 0.25);
        border: 2px solid #6366f1;
        pointer-events: none;
        z-index: 2147483640;
        transition: all 0.2s ease-out;
        box-sizing: border-box;
      }
    `;

    root.appendChild(style);

    // Badge Button
    const badge = document.createElement("div");
    badge.className = "mct-badge";
    badge.title = "Open MCTracker Diagnostics";
    badge.innerHTML = `
      <svg viewBox="0 0 24 24">
        <path d="M19.14,12.94c0.04-0.3,0.06-0.61,0.06-0.94c0-0.32-0.02-0.64-0.07-0.94l2.03-1.58c0.18-0.14,0.23-0.41,0.12-0.61 l-1.92-3.32c-0.12-0.22-0.37-0.29-0.59-0.22l-2.39,0.96c-0.5-0.38-1.03-0.7-1.62-0.94L14.4,2.81c-0.04-0.24-0.24-0.41-0.48-0.41 h-3.84c-0.24,0-0.43,0.17-0.47,0.41L9.25,5.35C8.66,5.59,8.12,5.92,7.63,6.29L5.24,5.33c-0.22-0.08-0.47,0-0.59,0.22L2.74,8.87 c-0.12,0.21-0.08,0.47,0.12,0.61l2.03,1.58C4.84,11.36,4.8,11.69,4.8,12s0.04,0.64,0.07,0.94l-2.03,1.58 c-0.18,0.14-0.23,0.41-0.12,0.61l1.92,3.32c0.12,0.22,0.37,0.29,0.59,0.22l2.39-0.96c0.5,0.38,1.03,0.7,1.62,0.94l0.36,2.54 c0.05,0.24,0.24,0.41,0.48,0.41h3.84c0.24,0,0.44-0.17,0.47-0.41l0.36-2.54c0.59-0.24,1.13-0.56,1.62-0.94l2.39,0.96 c0.22,0.08,0.47,0,0.59-0.22l1.92-3.32c0.12-0.22,0.07-0.47-0.12-0.61L19.14,12.94z M12,15.6c-1.98,0-3.6-1.62-3.6-3.6 s1.62-3.6,3.6-3.6s3.6,1.62,3.6,3.6S13.98,15.6,12,15.6z"/>
      </svg>
    `;
    badge.addEventListener("click", () => this.toggleExpand());
    root.appendChild(badge);

    // Sidebar
    const sidebar = document.createElement("div");
    sidebar.className = "mct-sidebar";
    sidebar.innerHTML = `
      <div class="mct-header">
        <div class="mct-title">MCTracker Diagnostics</div>
        <button class="mct-close-btn">&times;</button>
      </div>
      <div class="mct-content">
        <!-- Telemetry -->
        <div class="mct-section">
          <div class="mct-section-title">Performance Telemetry</div>
          <div class="mct-grid-telemetry">
            <div class="mct-metric">
              <span class="mct-metric-label">DOM Nodes</span>
              <span class="mct-metric-value" id="mct-val-dom">${this.domSize}</span>
            </div>
            <div class="mct-metric">
              <span class="mct-metric-label">Mutations</span>
              <span class="mct-metric-value" id="mct-val-mutations">${this.mutationCount}</span>
            </div>
            <div class="mct-metric">
              <span class="mct-metric-label">Last Latency</span>
              <span class="mct-metric-value" id="mct-val-latency">${this.lastLatency.toFixed(1)} ms</span>
            </div>
            <div class="mct-metric">
              <span class="mct-metric-label">Memory Wakeups</span>
              <span class="mct-metric-value" id="mct-val-memory">Healthy</span>
            </div>
          </div>
        </div>

        <!-- Extraction Candidates -->
        <div class="mct-section">
          <div class="mct-section-title">Candidate Containers</div>
          <div id="mct-candidates-list" style="display: flex; flex-direction: column; gap: 4px;">
            <div style="color: #64748b; font-style: italic;">No candidates loaded</div>
          </div>
        </div>

        <!-- Selector Debugging -->
        <div class="mct-section">
          <div class="mct-section-title">Manual Selector Match</div>
          <div>Test standard query selectors against viewport elements:</div>
          <div class="mct-input-group">
            <input type="text" class="mct-input" id="mct-selector-input" placeholder=".question-container, .ques-text" />
            <button class="mct-btn" id="mct-selector-test">Test</button>
          </div>
          <div id="mct-selector-result" style="margin-top: 8px; color: #94a3b8;"></div>
        </div>

        <!-- Scraping Trigger -->
        <div class="mct-section" style="display: flex; flex-direction: column; gap: 8px;">
          <div class="mct-section-title">Scraper Controls</div>
          <button class="mct-btn" id="mct-trigger-scrape" style="width: 100%;">Trigger Manual Scrape</button>
        </div>
      </div>
    `;

    sidebar.querySelector(".mct-close-btn")!.addEventListener("click", () => this.toggleExpand());
    sidebar.querySelector("#mct-selector-test")!.addEventListener("click", () => this.testCustomSelector());
    sidebar.querySelector("#mct-trigger-scrape")!.addEventListener("click", () => this.triggerScrape());

    root.appendChild(sidebar);
    document.body.appendChild(root);
    this.container = sidebar;
  }

  private toggleExpand(): void {
    this.isExpanded = !this.isExpanded;
    if (this.isExpanded) {
      this.container?.classList.add("open");
      this.refreshCandidates();
    } else {
      this.container?.classList.remove("open");
      this.removeHighlight();
    }
  }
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

  private setupListeners(): void {
    // Monitor document mutations
    const observer = new MutationObserver((mutations) => {
      let hasRealMutation = false;
      for (const mut of mutations) {
        if (this.shouldIgnoreNode(mut.target)) {
          continue;
        }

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

        hasRealMutation = true;
        break;
      }

      if (!hasRealMutation) return;

      this.mutationCount++;
      this.domSize = document.getElementsByTagName("*").length;
      this.updateTelemetry();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    window.addEventListener("mct-extraction-complete", (e: any) => {
      if (e.detail && typeof e.detail.latency === "number") {
        this.reportLatency(e.detail.latency);
      }
    });
  }

  private updateTelemetry(): void {
    if (!this.isExpanded) return;

    const domEl = document.getElementById("mct-val-dom");
    const mutEl = document.getElementById("mct-val-mutations");
    const latEl = document.getElementById("mct-val-latency");

    if (domEl) domEl.textContent = String(this.domSize);
    if (mutEl) mutEl.textContent = String(this.mutationCount);
    if (latEl) latEl.textContent = `${this.lastLatency.toFixed(1)} ms`;
  }

  /**
   * Updates last extraction latency telemetry.
   */
  public reportLatency(ms: number): void {
    this.lastLatency = ms;
    this.updateTelemetry();
  }

  private refreshCandidates(): void {
    const listEl = document.getElementById("mct-candidates-list");
    if (!listEl) return;

    listEl.innerHTML = "";

    try {
      const { candidates } = collectHeuristicQuestionCandidates(document.body, "diagnostics");
      if (candidates.length === 0) {
        listEl.innerHTML = `<div style="color: #64748b; font-style: italic;">No candidates located</div>`;
        return;
      }

      // Sort by score
      candidates.sort((a, b) => b.score - a.score);

      candidates.forEach((cand, idx) => {
        const item = document.createElement("div");
        item.className = `mct-candidate-item ${idx === 0 ? "selected" : ""}`;
        item.innerHTML = `
          <div>
            <strong>${cand.el.tagName}</strong> <span style="color: #64748b;">${cand.el.className.split(" ")[0] || ""}</span>
          </div>
          <span class="mct-score-badge">${cand.score.toFixed(1)}</span>
        `;

        item.addEventListener("mouseenter", () => this.drawHighlight(cand.el));
        item.addEventListener("mouseleave", () => this.removeHighlight());
        listEl.appendChild(item);
      });
    } catch (err: any) {
      listEl.innerHTML = `<div style="color: #ef4444;">Error building candidates tree</div>`;
      logger.error("DIAGNOSTICS", "Error loading candidates", err.message);
    }
  }

  private drawHighlight(el: HTMLElement): void {
    this.removeHighlight();

    const rect = el.getBoundingClientRect();
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;

    const overlay = document.createElement("div");
    overlay.className = "mct-highlight-overlay";
    overlay.setAttribute("data-mct-ignore", "true");
    overlay.style.top = `${rect.top + scrollY}px`;
    overlay.style.left = `${rect.left + scrollX}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = `${rect.height}px`;

    document.body.appendChild(overlay);
    this.highlightBox = overlay;
  }

  private removeHighlight(): void {
    if (this.highlightBox) {
      this.highlightBox.remove();
      this.highlightBox = null;
    }
  }

  private async testCustomSelector(): Promise<void> {
    const inputEl = document.getElementById("mct-selector-input") as HTMLInputElement;
    const resultEl = document.getElementById("mct-selector-result");
    if (!inputEl || !resultEl) return;

    const selector = inputEl.value.trim();
    if (!selector) {
      resultEl.textContent = "Please enter a valid CSS Selector";
      resultEl.style.color = "#ef4444";
      return;
    }

    try {
      const match = document.querySelector(selector);
      if (match) {
        resultEl.textContent = `Match found! Element: <${match.tagName.toLowerCase()}>`;
        resultEl.style.color = "#10b981";
        this.drawHighlight(match as HTMLElement);
        // Highlight matching selector
        setTimeout(() => this.removeHighlight(), 3000);
      } else {
        resultEl.textContent = "No matching element found in active DOM";
        resultEl.style.color = "#ef4444";
      }
    } catch (e: any) {
      resultEl.textContent = `Invalid selector syntax: ${e.message}`;
      resultEl.style.color = "#ef4444";
    }
  }

  private async triggerScrape(): Promise<void> {
    const startTime = performance.now();
    try {
      const { scrapeCurrentQuestion } = await import("../extractor");
      const data = await scrapeCurrentQuestion();
      const latency = performance.now() - startTime;
      this.reportLatency(latency);
      alert(`Scraping Succeeded!\nLatency: ${latency.toFixed(1)}ms\nQuestion Text: "${(data.questionText || "").slice(0, 80)}..."`);
    } catch (err: any) {
      alert(`Scraping Failed: ${err.message}`);
    }
  }
}

export const diagnosticsOverlay = new DiagnosticsOverlay();
