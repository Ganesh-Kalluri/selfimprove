/**
 * QuestionCard.ts — Dashboard Card Component
 * 
 * Key design decisions:
 * - Uses a "render signature" to skip re-render when question IDs + tags haven't changed.
 *   This prevents the hover-blink caused by store ticks (analytics, wellbeing timer).
 * - Cards are rendered immediately (no IntersectionObserver) since pagination caps the count.
 * - Images stay inline within question text, wrapped in q-img-wrap for constrained display.
 * - MathJax is typeset once after each genuine re-render.
 */

import { store } from "../store/DashboardStore";
import { Question } from "../../common/types";
import { splitNote } from "../../common/notes";
import { sanitizeHtml, escapeHtmlAttribute } from "../../common/sanitize";
import { Modals } from "./Modals";

export class QuestionCard {
  // Tracks the last rendered signature to skip no-op re-renders
  private static lastSignature = "";

  public static invalidateCache(): void {
    this.lastSignature = "";
  }

  public static init(): void {
    store.subscribe((state) => {
      this.renderList(state.filteredQuestions);
    });
  }

  // ── Compute a cheap signature for the question set ────────────────────────
  private static signature(questions: Question[]): string {
    return questions.map((q) => `${q.id}:${q.errorTag ?? ""}:${q.status}`).join("|");
  }

  private static renderList(questions: Question[]): void {
    const list = document.getElementById("question-list");
    const countBadge = document.getElementById("q-count-badge");
    if (!list) return;

    if (countBadge) {
      countBadge.textContent = `${questions.length} question${questions.length !== 1 ? "s" : ""}`;
    }

    // ── Skip re-render if nothing meaningful changed (prevents hover blink) ──
    const sig = this.signature(questions);
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    if (questions.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">📭</span>
          <p>No questions match the current filters.</p>
        </div>`;
      return;
    }

    const win = window as any;
    const hasMathJax = !!win.MathJax?.typesetPromise;
    if (hasMathJax) {
      list.classList.add("math-rendering");
    }

    list.innerHTML = questions.map((q) => this.buildCardHtml(q)).join("");

    list.querySelectorAll<HTMLElement>(".question-card").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.id;
        if (id) Modals.openDetailModal(id);
      });
    });

    // MathJax over the whole list once per genuine render
    if (hasMathJax) {
      win.MathJax.typesetPromise([list])
        .then(() => {
          list.classList.remove("math-rendering");
        })
        .catch((err: any) => {
          console.error(err);
          list.classList.remove("math-rendering");
        });
    }
  }

  // ── Build full card HTML ──────────────────────────────────────────────────
  private static buildCardHtml(q: Question): string {
    const statusCls = this.statusClassName(q.status);
    const safeId    = escapeHtmlAttribute(q.id);

    // Question text — images stay inline
    const rawQt   = sanitizeHtml(q.questionText || "");
    const { text: noteText, imagesHtml: noteImgsHtml } = splitNote(q.note);
    const hasImgs = /<img/i.test(rawQt) || !!noteImgsHtml;
    const qtHtml  = rawQt
      ? this.wrapImages(rawQt)
      : `<em class="q-empty">No question text extracted</em>`;

    const qImgsHtml = noteImgsHtml ? `<div class="q-scraped-images" style="margin-top: 10px;">${this.wrapImages(sanitizeHtml(noteImgsHtml))}</div>` : "";

    // Note section containing actual note text ONLY
    const noteSection = noteText
      ? `<div class="q-note-block">
           <div class="q-note-text">${sanitizeHtml(noteText)}</div>
         </div>`
      : "";

    // Answer chips
    const ansHtml = this.buildAnswerChips(q);

    return `
<div class="question-card card-status-${statusCls}" data-id="${safeId}">

  <div class="q-card-top">
    <span class="q-status-pill ${statusCls}">${this.statusLabel(q.status)}</span>
    <span class="q-section">${sanitizeHtml(q.section || "—")}</span>
    ${q.topic ? `<span class="q-topic-sep">·</span><span class="q-topic">${sanitizeHtml(q.topic)}</span>` : ""}
    ${q.isDuplicate ? `<span class="q-dup-badge">⚠ Dup</span>` : ""}
    ${q.difficulty  ? `<span class="q-difficulty ${this.difficultyClassName(q.difficulty)}">${sanitizeHtml(q.difficulty)}</span>` : ""}
    <span class="q-date">${this.formatDate(q.savedAt)}</span>
  </div>

  <div class="q-body ${hasImgs ? "has-images" : ""}">
    <div class="q-text">${qtHtml}</div>
    ${qImgsHtml}
  </div>

  ${ansHtml}
  ${noteSection}

  <div class="q-card-bottom">
    ${q.errorTag
      ? `<span class="tag-pill ${this.tagClassName(q.errorTag)}">[${sanitizeHtml(q.errorTag)}] ${this.tagName(q.errorTag)}</span>`
      : `<span class="tag-pill none">No Tag</span>`}
    ${q.solution ? `<span class="q-has-solution">💡 Solution</span>` : ""}
    <span class="q-speed">${sanitizeHtml(q.speedClassification || "")}</span>
  </div>

</div>`;
  }

  // ── Wrap every <img> so it stays constrained and has a light bg ──────────
  private static wrapImages(html: string): string {
    if (!html) return "";
    return html.replace(/<img([^>]*)>/gi, (_m, attrs) => {
      return `<span class="q-img-wrap"><img${attrs} loading="lazy"></span>`;
    });
  }

  // ── Answer chips ──────────────────────────────────────────────────────────
  private static buildAnswerChips(q: Question): string {
    const user    = (q.userAnswer    || "").trim();
    const correct = (q.correctAnswer || "").trim();
    if (!user && !correct) return "";

    const isCorrect = q.status === "Correct";

    const userChip = user && user !== "Not Attempted"
      ? `<span class="q-ans-chip user ${isCorrect ? "correct" : "wrong"}">
           <span class="q-ans-label">You:</span>
           <span class="q-ans-val">${sanitizeHtml(user)}</span>
         </span>`
      : "";

    const correctChip = correct && correct !== "[Could not extract answer]"
      ? `<span class="q-ans-chip correct-ans">
           <span class="q-ans-label">✓</span>
           <span class="q-ans-val">${sanitizeHtml(correct)}</span>
         </span>`
      : "";

    if (!userChip && !correctChip) return "";
    return `<div class="q-ans-row">${userChip}${correctChip}</div>`;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  private static formatDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit", month: "short", year: "numeric",
    });
  }

  private static statusLabel(status: string | null | undefined): string {
    const s = (status || "").toLowerCase();
    if (s === "correct")   return "✓ Correct";
    if (s === "incorrect") return "✗ Wrong";
    return "— Skipped";
  }

  private static tagName(t: string | null | undefined): string {
    return { C: "Concept", S: "Speed", A: "Attention", G: "Guess" }[t || ""] || "";
  }

  private static statusClassName(status: string | null | undefined): string {
    const n = (status || "unattempted").toLowerCase();
    return ["correct", "incorrect", "unattempted"].includes(n) ? n : "unattempted";
  }

  private static tagClassName(tag: string | null | undefined): string {
    return tag && ["C", "S", "A", "G"].includes(tag) ? tag : "none";
  }

  private static difficultyClassName(difficulty: string | null | undefined): string {
    const n = (difficulty || "").toLowerCase();
    return ["easy", "medium", "hard"].includes(n) ? n : "medium";
  }
}
