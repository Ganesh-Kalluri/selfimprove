/**
 * dashboard.ts — Central Dashboard Bootstrapper and Router Mount
 */

import { store } from "./store/DashboardStore";
import { FilterPanel } from "./components/FilterPanel";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { WellbeingAdvisor } from "./components/WellbeingAdvisor";
import { Modals } from "./components/Modals";
import { QuestionCard } from "./components/QuestionCard";
import { runExport } from "./export";
import { sendBg } from "../common/sendBg";
import { showToast } from "./components/Toast";
import { Question } from "../common/types";
import {
  validateAndMigrateImport,
  detectImportConflicts,
  triggerPreImportBackup,
  executeImport,
} from "./db-io";

// Local state for import parsing
let parsedImportData: any = null;

// ─── Bootstrap Entry Point ────────────────────────────────────────────────────
async function init() {
  try {
    // 1. Initialize store data
    await store.loadAll();

    // 2. Initialize subcomponents
    FilterPanel.init();
    AnalyticsDashboard.init();
    WellbeingAdvisor.init();
    Modals.init();
    QuestionCard.init();

    // 3. Initialize core page events
    initPagination();
    initImportManager();
    initExportManager();
    initPaginationSync();
    initCollapsiblePanels();

  } catch (err) {
    console.error("Dashboard failed to initialize:", err);
    showToast("Dashboard failed to initialize completely", "error");
  }
}

// ─── Collapsible Panels (Advisory + Analytics) ────────────────────────────────
function initCollapsiblePanels() {
  const panels: Array<{ panelId: string; toggleId: string; storageKey: string }> = [
    { panelId: "advisory-panel",  toggleId: "advisory-toggle",  storageKey: "mct_advisory_panel_collapsed" },
    { panelId: "analytics-panel", toggleId: "analytics-toggle", storageKey: "mct_analytics_panel_collapsed" },
  ];

  panels.forEach(({ panelId, toggleId, storageKey }) => {
    const panel  = document.getElementById(panelId);
    const toggle = document.getElementById(toggleId);
    if (!panel || !toggle) return;

    // Restore persisted state
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      chrome.storage.local.get([storageKey], (result) => {
        const isCollapsed = result[storageKey] !== false; // default collapsed
        panel.classList.toggle("collapsed", isCollapsed);
      });
    }

    // Toggle on click
    toggle.addEventListener("click", () => {
      const isCollapsed = panel.classList.toggle("collapsed");
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [storageKey]: isCollapsed });
      }
    });
  });
}


// ─── Pagination Event Listeners ───────────────────────────────────────────────
function initPagination() {
  const btnPrev = document.getElementById("btn-page-prev");
  const btnNext = document.getElementById("btn-page-next");

  if (btnPrev) {
    btnPrev.addEventListener("click", () => {
      const state = store.getState();
      if (state.currentPage > 0) {
        store.changePage(state.currentPage - 1);
      }
    });
  }

  if (btnNext) {
    btnNext.addEventListener("click", () => {
      const state = store.getState();
      if (state.currentPage < state.totalPages - 1) {
        store.changePage(state.currentPage + 1);
      }
    });
  }
}

function initPaginationSync() {
  store.subscribe((state) => {
    const btnPrev = document.getElementById("btn-page-prev") as HTMLButtonElement;
    const btnNext = document.getElementById("btn-page-next") as HTMLButtonElement;
    const pageInfo = document.getElementById("page-info");

    if (btnPrev) btnPrev.disabled = state.currentPage === 0;
    if (btnNext) btnNext.disabled = state.currentPage >= state.totalPages - 1;

    if (pageInfo) {
      pageInfo.textContent = `Page ${state.currentPage + 1} of ${state.totalPages} (${state.totalItems} items)`;
    }
  });
}

// ─── Import Manager Integration ───────────────────────────────────────────────
function initImportManager() {
  const fileInput = document.getElementById("import-file") as HTMLInputElement;
  const triggerBtn = document.getElementById("btn-import-trigger");
  const executeBtn = document.getElementById("btn-import-execute") as HTMLButtonElement;
  const filenameDiv = document.getElementById("import-filename");

  const conflictOverlay = document.getElementById("conflict-modal-overlay");
  const conflictSummary = document.getElementById("conflict-summary");
  const btnConflictCancel = document.getElementById("btn-conflict-cancel");
  const btnConflictProceed = document.getElementById("btn-conflict-proceed");

  if (!fileInput || !triggerBtn || !executeBtn || !filenameDiv) return;

  triggerBtn.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) {
      parsedImportData = null;
      filenameDiv.textContent = "No file selected";
      executeBtn.disabled = true;
      return;
    }

    filenameDiv.textContent = file.name;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        parsedImportData = validateAndMigrateImport(json);
        executeBtn.disabled = false;
        showToast("Backup file validated successfully", "success");
      } catch (err: any) {
        parsedImportData = null;
        executeBtn.disabled = true;
        filenameDiv.textContent = "Invalid file";
        showToast("Failed to validate backup: " + err.message, "error");
      }
    };
    reader.readAsText(file);
  });

  const resetImportState = () => {
    fileInput.value = "";
    parsedImportData = null;
    filenameDiv.textContent = "No file selected";
    executeBtn.disabled = true;
  };

  executeBtn.addEventListener("click", async () => {
    if (!parsedImportData) return;

    executeBtn.disabled = true;
    executeBtn.textContent = "⏳ Importing...";

    try {
      showToast("Creating auto-backup...", "info");
      const backupSuccess = await triggerPreImportBackup();
      if (backupSuccess) {
        showToast("Pre-import safety backup created successfully", "success");
      } else {
        showToast("Auto-backup failed, proceeding anyway...", "error");
      }

      const conflicts = await detectImportConflicts(parsedImportData.questions);
      if (conflicts.length > 0) {
        if (conflictSummary && conflictOverlay) {
          conflictSummary.textContent = `Found ${conflicts.length} conflicting questions out of ${parsedImportData.questions.length} imported questions. Choose how to proceed:`;
          conflictOverlay.classList.remove("hidden");
        }
      } else {
        await executeImport(parsedImportData.questions, "overwrite", [], parsedImportData.settings);
        QuestionCard.invalidateCache();
        showToast(`Successfully imported ${parsedImportData.questions.length} questions`, "success");
        resetImportState();
        await store.loadAll();
      }
    } catch (err: any) {
      showToast("Import failed: " + err.message, "error");
    } finally {
      executeBtn.textContent = "📥 Import Database";
      if (parsedImportData) executeBtn.disabled = false;
    }
  });

  if (btnConflictCancel && conflictOverlay) {
    btnConflictCancel.addEventListener("click", () => {
      conflictOverlay.classList.add("hidden");
      showToast("Import cancelled by user", "info");
      resetImportState();
    });
  }

  if (btnConflictProceed && conflictOverlay) {
    btnConflictProceed.addEventListener("click", async () => {
      if (!parsedImportData) return;
      const strategyRadio = document.querySelector('input[name="conflict-strategy"]:checked') as HTMLInputElement;
      const strategy = (strategyRadio?.value || "skip") as "skip" | "overwrite" | "keep-both";

      conflictOverlay.classList.add("hidden");
      executeBtn.disabled = true;
      executeBtn.textContent = "⏳ Importing...";

      try {
        const conflicts = await detectImportConflicts(parsedImportData.questions);
        await executeImport(parsedImportData.questions, strategy, conflicts, parsedImportData.settings);
        QuestionCard.invalidateCache();
        showToast(`Successfully imported ${parsedImportData.questions.length} questions using strategy: ${strategy}`, "success");
        resetImportState();
        await store.loadAll();
      } catch (err: any) {
        showToast("Import failed: " + err.message, "error");
      } finally {
        executeBtn.textContent = "📥 Import Database";
      }
    });
  }
}

// ─── Export Manager Integration ───────────────────────────────────────────────
function initExportManager() {
  const btnExport = document.getElementById("btn-export-manager");
  if (!btnExport) return;

  btnExport.addEventListener("click", async () => {
    const scope = (document.getElementById("export-scope") as HTMLSelectElement)?.value || "filtered";
    const format = (document.getElementById("export-format") as HTMLSelectElement)?.value || "docx";

    let exportSet: Question[];
    const state = store.getState();

    if (scope === "filtered") {
      exportSet = state.filteredQuestions;
    } else if (scope === "wrong") {
      exportSet = state.allQuestions.filter((q) => q.status === "Incorrect");
    } else if (scope === "skipped") {
      exportSet = state.allQuestions.filter((q) => q.status === "Unattempted");
    } else {
      const res = await sendBg("GET_QUESTIONS", {});
      exportSet = res?.questions || [];
    }

    btnExport.textContent = "⏳ Generating…";
    (btnExport as HTMLButtonElement).disabled = true;

    try {
      await runExport(exportSet, format);
    } finally {
      btnExport.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
        Generate Export`;
      (btnExport as HTMLButtonElement).disabled = false;
    }
  });
}

// Kick Off Page Init on load
init();
