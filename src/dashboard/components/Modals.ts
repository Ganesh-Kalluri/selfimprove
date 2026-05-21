/**
 * Modals.ts — Dashboard Dialog Overlay Controller Component
 */

import { store } from "../store/DashboardStore";
import { Question } from "../../common/types";
import { splitNote } from "../../common/notes";
import { sanitizeHtml, setSafeHtml, escapeHtmlAttribute } from "../../common/sanitize";
import { showToast } from "./Toast";
import { sendBg } from "../../common/sendBg";

export class Modals {
  private static modalQuestion: Question | null = null;
  private static modalSelectedTag: string | null = null;
  private static countdownInterval: any = null;

  public static init(): void {
    this.initDetailModal();
    this.initDangerModal();
    this.initHealthModal();
  }

  // ─── Detail Modal ──────────────────────────────────────────────────────────
  public static openDetailModal(id: string): void {
    const state = store.getState();
    const q = state.allQuestions.find((x) => x.id === id);
    if (!q) return;

    this.modalQuestion = { ...q };
    this.modalSelectedTag = q.errorTag || null;

    const overlay = document.getElementById("modal-overlay");
    if (overlay) overlay.classList.remove("hidden");

    const badge = document.getElementById("modal-status-badge");
    if (badge) {
      badge.textContent = q.status || "Unattempted";
      badge.className = `preview-badge ${this.statusClassName(q.status)}`;
    }

    const setEl = (elId: string, val: string, useInner = false) => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (useInner) {
        setSafeHtml(el, val);
      } else {
        el.textContent = val;
      }
    };

    setEl("modal-speed", q.speedClassification || "—");
    setEl("modal-difficulty", q.difficulty || "—");
    setEl("modal-section", q.section || "—");
    setEl("modal-topic", q.topic || "—");
    setEl("modal-date", this.formatDate(q.savedAt));
    setEl("modal-question", q.questionText || "—", true);
    setEl("modal-user-ans", q.userAnswer || "—", true);
    setEl("modal-correct-ans", q.correctAnswer || "—", true);
    setEl("modal-user-time", q.rawUserTime || "—");
    setEl("modal-avg-time", q.rawAvgTime || "—");

    // ── Solution Panel ───────────────────────────────────────────────────────
    const solutionContainer = document.getElementById("modal-solution-container");
    const solutionEl = document.getElementById("modal-solution");
    if (solutionContainer && solutionEl) {
      if (q.solution) {
        solutionContainer.classList.remove("hidden");
        setSafeHtml(solutionEl, q.solution);
      } else {
        solutionContainer.classList.add("hidden");
        solutionEl.innerHTML = "";
      }
    }

    const noteEl = document.getElementById("modal-note") as HTMLTextAreaElement;
    const noteImagesEl = document.getElementById("modal-note-images");
    if (q.note) {
      const { text, imagesHtml } = splitNote(q.note);
      if (noteEl) noteEl.value = text;
      if (noteImagesEl) {
        setSafeHtml(noteImagesEl, imagesHtml || "");
      }
    } else {
      if (noteEl) noteEl.value = "";
      if (noteImagesEl) noteImagesEl.innerHTML = "";
    }

    document.querySelectorAll(".tag-btn-modal").forEach((btn) => {
      btn.classList.toggle("active", (btn as HTMLElement).dataset.tag === this.modalSelectedTag);
    });

    const modalBody = document.querySelector(".modal-body") as HTMLElement;
    const win = window as any;
    if (win.MathJax && win.MathJax.typesetPromise && modalBody) {
      modalBody.classList.add("math-rendering");
      win.MathJax.typesetPromise([modalBody])
        .then(() => {
          modalBody.classList.remove("math-rendering");
        })
        .catch((err: any) => {
          console.error(err);
          modalBody.classList.remove("math-rendering");
        });
    }
  }

  private static initDetailModal(): void {
    const modalClose = document.getElementById("modal-close");
    if (modalClose) modalClose.addEventListener("click", () => this.closeDetailModal());

    const modalOverlay = document.getElementById("modal-overlay");
    if (modalOverlay) {
      modalOverlay.addEventListener("click", (e) => {
        if (e.target === modalOverlay) this.closeDetailModal();
      });
    }

    document.querySelectorAll(".tag-btn-modal").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = (btn as HTMLElement).dataset.tag || null;
        this.modalSelectedTag = this.modalSelectedTag === tag ? null : tag;
        document
          .querySelectorAll(".tag-btn-modal")
          .forEach((b) =>
            b.classList.toggle("active", (b as HTMLElement).dataset.tag === this.modalSelectedTag)
          );
      });
    });

    const modalSave = document.getElementById("modal-save");
    if (modalSave) {
      modalSave.addEventListener("click", async () => {
        if (!this.modalQuestion) return;
        const noteEl = document.getElementById("modal-note") as HTMLTextAreaElement;

        const { imagesHtml } = splitNote(this.modalQuestion.note);
        const textNote = noteEl?.value.trim() || "";
        let finalNote = textNote;
        if (imagesHtml) {
          finalNote = `Question image(s):\n${imagesHtml}\n\n${textNote}`.trim();
        }

        await store.updateQuestion(this.modalQuestion.id, {
          errorTag: this.modalSelectedTag || null,
          note: finalNote,
        });

        this.closeDetailModal();
        showToast("Changes saved successfully", "success");
      });
    }

    const modalDelete = document.getElementById("modal-delete");
    if (modalDelete) {
      modalDelete.addEventListener("click", async () => {
        if (!this.modalQuestion) return;
        if (!confirm("Delete this question from your tracker?")) return;
        await store.deleteQuestion(this.modalQuestion.id);
        this.closeDetailModal();
        showToast("Question deleted", "success");
      });
    }
  }

  private static closeDetailModal(): void {
    const overlay = document.getElementById("modal-overlay");
    if (overlay) overlay.classList.add("hidden");
    this.modalQuestion = null;
    this.modalSelectedTag = null;
    const noteImagesEl = document.getElementById("modal-note-images");
    if (noteImagesEl) {
      noteImagesEl.innerHTML = "";
    }
    const solutionContainer = document.getElementById("modal-solution-container");
    const solutionEl = document.getElementById("modal-solution");
    if (solutionContainer) solutionContainer.classList.add("hidden");
    if (solutionEl) solutionEl.innerHTML = "";
  }

  // ─── Danger Modal ──────────────────────────────────────────────────────────
  private static initDangerModal(): void {
    const overlay = document.getElementById("danger-modal-overlay");
    const btnClearData = document.getElementById("btn-clear-data");
    const btnDangerClose = document.getElementById("btn-danger-close");
    const btnDangerCancel = document.getElementById("btn-danger-cancel");
    const btnDangerConfirm = document.getElementById("btn-danger-confirm") as HTMLButtonElement;
    const confirmInput = document.getElementById("danger-confirm-input") as HTMLInputElement;
    const countdownBox = document.getElementById("danger-countdown");
    const btnCancelCountdown = document.getElementById("btn-cancel-countdown");

    if (!overlay || !btnClearData) return;

    const openModal = () => {
      overlay.classList.remove("hidden");
      if (confirmInput) {
        confirmInput.value = "";
        confirmInput.disabled = false;
        confirmInput.focus();
      }
      if (btnDangerConfirm) btnDangerConfirm.disabled = true;
      if (countdownBox) countdownBox.classList.add("hidden");
      if (btnDangerCancel) btnDangerCancel.disabled = false;
      if (btnDangerClose) btnDangerClose.disabled = false;
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
    };

    const closeModal = () => {
      overlay.classList.add("hidden");
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
    };

    btnClearData.addEventListener("click", openModal);
    if (btnDangerClose) btnDangerClose.addEventListener("click", closeModal);
    if (btnDangerCancel) btnDangerCancel.addEventListener("click", closeModal);

    if (confirmInput) {
      confirmInput.addEventListener("input", () => {
        if (btnDangerConfirm) {
          btnDangerConfirm.disabled = confirmInput.value.trim().toUpperCase() !== "DELETE";
        }
      });
    }

    if (btnDangerConfirm) {
      btnDangerConfirm.addEventListener("click", () => {
        if (confirmInput.value.trim().toUpperCase() !== "DELETE") return;

        if (countdownBox) countdownBox.classList.remove("hidden");
        btnDangerConfirm.disabled = true;
        if (confirmInput) confirmInput.disabled = true;
        if (btnDangerCancel) btnDangerCancel.disabled = true;
        if (btnDangerClose) btnDangerClose.disabled = true;

        let secondsLeft = 5;
        const countdownNum = document.getElementById("countdown-num");
        const countdownSec = document.getElementById("countdown-sec");

        if (countdownNum) countdownNum.textContent = String(secondsLeft);
        if (countdownSec) countdownSec.textContent = String(secondsLeft);

        this.countdownInterval = setInterval(async () => {
          secondsLeft--;
          if (countdownNum) countdownNum.textContent = String(secondsLeft);
          if (countdownSec) countdownSec.textContent = String(secondsLeft);

          if (secondsLeft <= 0) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;

            try {
              showToast("Creating auto-backup...", "info");
              const backupRes = await sendBg("CREATE_BACKUP", {
                triggeredBy: "pre-clear",
                label: "Auto-Backup before Clear Data",
              });
              if (backupRes?.success) {
                showToast("Backup snapshot created successfully", "success");
              } else {
                showToast("Backup snapshot creation failed: " + (backupRes?.error || "unknown error"), "error");
              }

              showToast("Clearing all data...", "info");
              await store.clearAllData();
              showToast("All data cleared successfully", "success");
            } catch (e: any) {
              showToast("Error executing deletion: " + e.message, "error");
            } finally {
              if (confirmInput) {
                confirmInput.disabled = false;
                confirmInput.value = "";
              }
              if (btnDangerCancel) btnDangerCancel.disabled = false;
              if (btnDangerClose) btnDangerClose.disabled = false;
              if (btnDangerConfirm) btnDangerConfirm.disabled = true;
              if (countdownBox) countdownBox.classList.add("hidden");
              closeModal();
            }
          }
        }, 1000);
      });
    }

    if (btnCancelCountdown) {
      btnCancelCountdown.addEventListener("click", () => {
        if (this.countdownInterval) {
          clearInterval(this.countdownInterval);
          this.countdownInterval = null;
        }
        if (countdownBox) countdownBox.classList.add("hidden");
        if (confirmInput) {
          confirmInput.disabled = false;
          confirmInput.focus();
        }
        if (btnDangerCancel) btnDangerCancel.disabled = false;
        if (btnDangerClose) btnDangerClose.disabled = false;
        if (btnDangerConfirm) btnDangerConfirm.disabled = false;
      });
    }
  }

  // ─── Health Modal ──────────────────────────────────────────────────────────
  private static initHealthModal(): void {
    const badge = document.getElementById("health-badge");
    const modalOverlay = document.getElementById("health-modal-overlay");
    const closeBtn = document.getElementById("health-modal-close");
    const recheckBtn = document.getElementById("btn-recheck-health");
    const repairBtn = document.getElementById("btn-repair-db");
    const scoreBig = document.getElementById("health-score-big");
    const issuesList = document.getElementById("health-issues-list");

    if (!badge || !modalOverlay || !closeBtn || !recheckBtn || !repairBtn || !scoreBig || !issuesList) return;

    badge.addEventListener("click", () => {
      modalOverlay.classList.remove("hidden");
      this.refreshHealthReport();
    });

    closeBtn.addEventListener("click", () => {
      modalOverlay.classList.add("hidden");
    });

    modalOverlay.addEventListener("click", (e) => {
      if (e.target === modalOverlay) modalOverlay.classList.add("hidden");
    });

    recheckBtn.addEventListener("click", () => this.refreshHealthReport());

    repairBtn.addEventListener("click", async () => {
      repairBtn.disabled = true;
      repairBtn.textContent = "⏳ Repairing...";
      try {
        const res = await sendBg("REPAIR_DATABASE");
        if (res?.success) {
          showToast(`Auto-repair complete! Fixed ${res.result?.fixed || 0} issues.`, "success");
          await store.loadAll();
          await this.refreshHealthReport();
        } else {
          showToast("Auto-repair failed: " + (res?.error || "unknown error"), "error");
        }
      } catch (err: any) {
        showToast("Auto-repair error: " + err.message, "error");
      } finally {
        repairBtn.disabled = false;
        repairBtn.textContent = "🔧 Auto-Repair Database";
      }
    });

    // Subscribe to store to display small health badge dynamically
    store.subscribe((state) => {
      if (!state.healthReport) return;
      const score = state.healthReport.score;
      const smallScoreSpan = document.getElementById("health-score");
      if (smallScoreSpan) smallScoreSpan.textContent = String(score);
      badge.className = "health-badge " + (score >= 90 ? "green" : score >= 70 ? "amber" : "red");
    });
  }

  private static async refreshHealthReport(): Promise<void> {
    const scoreBig = document.getElementById("health-score-big");
    const issuesList = document.getElementById("health-issues-list");
    if (!scoreBig || !issuesList) return;

    scoreBig.textContent = "⏳";
    issuesList.innerHTML = `<p style="text-align:center;color:var(--text-muted);">Running diagnostic audit...</p>`;

    await store.loadHealthReport();
    const report = store.getState().healthReport;

    if (report) {
      const { score, duplicateIds, brokenImageRefs, missingFields } = report;
      scoreBig.textContent = String(score);

      const issues: string[] = [];

      if (duplicateIds.length > 0) {
        issues.push(`
          <div class="health-issue-card severity-high" style="margin-bottom:8px;padding:10px;background:rgba(239,68,68,0.1);border-left:4px solid var(--accent-red);border-radius:4px;">
            <strong>⚡ Duplicate Database IDs (${duplicateIds.length})</strong>
            <p style="font-size:12px;color:var(--text-muted);margin:4px 0 0 0;">Multiple records share the same question identifier, which can cause inconsistent sync states.</p>
          </div>
        `);
      }

      if (brokenImageRefs.length > 0) {
        issues.push(`
          <div class="health-issue-card severity-medium" style="margin-bottom:8px;padding:10px;background:rgba(251,191,36,0.1);border-left:4px solid var(--accent-yellow);border-radius:4px;">
            <strong>🖼️ Broken Image References (${brokenImageRefs.length})</strong>
            <p style="font-size:12px;color:var(--text-muted);margin:4px 0 0 0;">Some questions reference missing or unreachable image sources (CORS blocks or expired links).</p>
          </div>
        `);
      }

      if (missingFields.length > 0) {
        issues.push(`
          <div class="health-issue-card severity-low" style="margin-bottom:8px;padding:10px;background:rgba(59,130,246,0.1);border-left:4px solid #3b82f6;border-radius:4px;">
            <strong>📝 Missing Question Metadata (${missingFields.length})</strong>
            <p style="font-size:12px;color:var(--text-muted);margin:4px 0 0 0;">Some question records have empty section text, status fields, or core components.</p>
          </div>
        `);
      }

      if (issues.length === 0) {
        issuesList.innerHTML = `
          <div style="text-align:center;padding:20px;color:#22c55e;">
            <div style="font-size:24px;margin-bottom:5px;">✨</div>
            <strong>Database is 100% healthy!</strong>
            <p style="font-size:12px;color:var(--text-muted);margin:4px 0 0 0;">All schemas validated and indexes are consistent.</p>
          </div>
        `;
      } else {
        issuesList.innerHTML = issues.join("");
      }
    } else {
      scoreBig.textContent = "ERR";
      issuesList.innerHTML = `<p style="text-align:center;color:var(--accent-red);">Audit failed to run.</p>`;
    }
  }

  // ─── String Class Generators ────────────────────────────────────────────────
  private static statusClassName(status: string | null | undefined): string {
    const normalized = (status || "unattempted").toLowerCase();
    return ["correct", "incorrect", "unattempted"].includes(normalized) ? normalized : "unattempted";
  }

  private static formatDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
}
