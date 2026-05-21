/**
 * AnalyticsDashboard.ts — Performance Trend & Metrics Graphic Component
 */

import { store } from "../store/DashboardStore";
import { DailyAnalytics, TagFrequency, SectionBreakdown } from "../../common/types";
import { escapeHtmlAttribute, sanitizeHtml } from "../../common/sanitize";

export class AnalyticsDashboard {
  public static init(): void {
    store.subscribe((state) => {
      if (state.analytics) {
        const { daily, sectionBreakdown, tagFrequency, trend } = state.analytics;

        const accBig = document.getElementById("acc-big");
        if (accBig) accBig.textContent = daily.attempted > 0 ? `${daily.accuracyPercent}%` : "—";

        const sc = document.getElementById("s-correct");
        const si = document.getElementById("s-incorrect");
        const sk = document.getElementById("s-skip");
        if (sc) sc.textContent = String(daily.correct);
        if (si) si.textContent = String(daily.incorrect);
        if (sk) sk.textContent = String(daily.unattempted);

        this.drawTrendBars(trend);
        this.renderTagDist(tagFrequency);
        this.renderSectionBreakdown(sectionBreakdown);
      }

      if (state.intelligence) {
        const { advice, focusAreas, performanceScore } = state.intelligence;

        const advText = document.getElementById("advisory-text");
        if (advText) advText.textContent = advice;

        const advScore = document.getElementById("advisory-score");
        if (advScore) advScore.textContent = String(performanceScore);

        const advFocus = document.getElementById("advisory-focus-areas");
        if (advFocus) {
          advFocus.innerHTML = focusAreas
            .map((area: string) => `<span class="advisory-chip">${sanitizeHtml(area)}</span>`)
            .join("");
        }
      }
    });
  }

  private static drawTrendBars(trend: DailyAnalytics[]): void {
    const container = document.getElementById("trend-bars-container");
    if (!container) return;

    container.innerHTML = trend
      .map((t) => {
        const pct = t.accuracyPercent;
        const barColor =
          pct >= 80 ? "#22c55e" : pct >= 60 ? "#fbbf24" : pct > 0 ? "#f87171" : "#334155";

        const d = new Date(t.date);
        const dayLabel = `${d.getDate()}/${d.getMonth() + 1}`;

        return `
        <div class="trend-bar-item" title="${t.date}: ${pct}% accuracy">
          <div class="trend-bar-fill-wrap">
            <div class="trend-bar-fill" style="height:${pct}%;background:${barColor};"></div>
          </div>
          <div class="trend-bar-pct">${t.attempted > 0 ? pct + "%" : "—"}</div>
          <div class="trend-bar-label">${dayLabel}</div>
        </div>`;
      })
      .join("");
  }

  private static renderTagDist(freq: TagFrequency): void {
    const container = document.getElementById("tag-dist");
    if (!container) return;

    const total = (Object.values(freq) as number[]).reduce((a, b) => a + b, 0) || 1;
    const tags: Array<{ tag: keyof TagFrequency; color: string }> = [
      { tag: "C", color: "#8b5cf6" },
      { tag: "S", color: "#f87171" },
      { tag: "A", color: "#fbbf24" },
      { tag: "G", color: "#22d3ee" },
    ];

    container.innerHTML = tags
      .map(({ tag, color }) => {
        const count = freq[tag] || 0;
        const pct = Math.round((count / total) * 100);
        return `
        <div class="tag-dist-item">
          <span class="tag-dist-label" style="color:${color}">${tag}</span>
          <div class="tag-dist-bar-wrap">
            <div class="tag-dist-bar" style="width:${pct}%;background:${color};"></div>
          </div>
          <span class="tag-dist-count">${count}</span>
        </div>`;
      })
      .join("");
  }

  private static renderSectionBreakdown(breakdown: SectionBreakdown): void {
    const container = document.getElementById("section-breakdown");
    if (!container) return;

    const entries = Object.entries(breakdown);
    if (entries.length === 0) {
      container.innerHTML = `<p style="color:var(--text-muted);font-size:12px;">No data yet.</p>`;
      return;
    }

    container.innerHTML = entries
      .map(([sec, stats]) => {
        const attempted = stats.correct + stats.incorrect;
        const acc = attempted > 0 ? Math.round((stats.correct / attempted) * 100) : 0;
        const shortSec = sec
          .replace("Quantitative", "Quant")
          .replace("English Language", "English")
          .replace("General Awareness", "Gen. Awareness")
          .replace("Computer Knowledge", "Computer");
        return `
        <div class="section-row">
          <span class="section-name" title="${escapeHtmlAttribute(sec)}">${sanitizeHtml(shortSec)}</span>
          <span class="section-acc">${attempted > 0 ? acc + "%" : "—"}</span>
          <span class="section-total">${stats.total}</span>
        </div>`;
      })
      .join("");
  }
}
