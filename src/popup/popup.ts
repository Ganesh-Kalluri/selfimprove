/**
 * popup.ts — Event-driven Popup View Controller
 */

import { Question, AnalyticsPayload } from "../common/types";
import { toLocalDateKey } from "../common/dates";
import { sanitizeHtml, setSafeHtml } from "../common/sanitize";
import { splitNote } from "../common/notes";
import { sendBg } from "../common/sendBg";
import { sendTabMessageWithRetry } from "../common/messaging";
import { MessageAction } from "../common/messages";


// ─── State ────────────────────────────────────────────────────────────────────
let scrapedData: Partial<Question> | null = null;
let selectedTag: string | null = null;

// ─── DOM References ───────────────────────────────────────────────────────────
const btnScrape = document.getElementById("btn-scrape") as HTMLButtonElement;
const btnSave = document.getElementById("btn-save") as HTMLButtonElement;
const btnDashboard = document.getElementById("btn-open-dashboard") as HTMLButtonElement;
const selSection = document.getElementById("sel-section") as HTMLSelectElement;
const inpTopic = document.getElementById("inp-topic") as HTMLInputElement;
const inpNote = document.getElementById("inp-note") as HTMLTextAreaElement;
const saveStatus = document.getElementById("save-status") as HTMLDivElement;
const scrapedPreview = document.getElementById("scraped-preview") as HTMLDivElement;
const tagHint = document.getElementById("tag-hint") as HTMLParagraphElement;

// Accuracy ring Elements
const accRingFill = document.getElementById("acc-ring-fill") as SVGPathElement | null;
const accPct = document.getElementById("acc-pct") as HTMLSpanElement;
const statCorrect = document.getElementById("stat-correct") as HTMLSpanElement;
const statIncorrect = document.getElementById("stat-incorrect") as HTMLSpanElement;
const statSkip = document.getElementById("stat-skip") as HTMLSpanElement;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function showStatus(msg: string, type: "success" | "error" = "success") {
  saveStatus.textContent = msg;
  saveStatus.className = `save-status ${type}`;
  setTimeout(() => {
    saveStatus.className = "save-status hidden";
  }, 3000);
}

function statusClassName(status: string | null | undefined): string {
  const normalized = (status || "unattempted").toLowerCase();
  return ["correct", "incorrect", "unattempted"].includes(normalized) ? normalized : "unattempted";
}

function tagClassName(tag: string | null | undefined): string {
  return tag && ["C", "S", "A", "G"].includes(tag) ? tag : "none";
}

function mergeNotes(primary: string, secondary: string | null | undefined): string {
  const first = primary.trim();
  const second = (secondary || "").trim();
  if (!second) return first;
  if (!first) return second;
  if (first.includes(second)) return first;
  return `${first}\n\n${second}`;
}

// ─── Accuracy Ring ────────────────────────────────────────────────────────────
async function updateAccuracy() {
  const res = await sendBg(MessageAction.GET_ANALYTICS);
  if (!res?.success || !res.data) return;

  const daily = (res.data as AnalyticsPayload).daily;
  const pct = daily.accuracyPercent;
  accPct.textContent = daily.attempted > 0 ? `${pct}%` : "–%";

  if (accRingFill) {
    const fill = Math.min(pct, 100);
    accRingFill.setAttribute("stroke-dasharray", `${fill}, 100`);

    let strokeColor = "#4f8ef7";
    if (pct >= 80) strokeColor = "#22c55e";
    else if (pct >= 60) strokeColor = "#fbbf24";
    else if (pct > 0) strokeColor = "#f87171";

    accRingFill.style.stroke = strokeColor;
  }

  statCorrect.textContent = String(daily.correct);
  statIncorrect.textContent = String(daily.incorrect);
  statSkip.textContent = String(daily.unattempted);
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetTab = (btn as HTMLElement).dataset.tab;
    if (!targetTab) return;

    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));

    btn.classList.add("active");
    const targetPanel = document.getElementById(`panel-${targetTab}`);
    if (targetPanel) {
      targetPanel.classList.add("active");
    }

    if (targetTab === "recent") {
      loadRecentQuestions();
    }
  });
});

// ─── Scrape Click ─────────────────────────────────────────────────────────────
btnScrape?.addEventListener("click", async () => {
  btnScrape.disabled = true;
  btnScrape.textContent = "Scraping…";

  try {
    if (typeof chrome === "undefined" || !chrome.tabs) {
      throw new Error("Chrome tabs API not available");
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active Testbook tab found.");

    const response = await sendTabMessageWithRetry(tab.id, MessageAction.SCRAPE_QUESTION);

    if (!response?.success) {
      throw new Error(
        response?.error ||
          "Content script did not respond. Refresh the Testbook page and try again."
      );
    }

    scrapedData = response.data;
    if (scrapedData) {
      renderScrapedPreview(scrapedData);
    }
    checkSaveReady();
  } catch (err: any) {
    showStatus(`❌ ${err.message}`, "error");
  } finally {
    btnScrape.disabled = false;
    btnScrape.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="btn-icon-svg">
        <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
      </svg>
      Scrape Current Page`;
  }
});

// ─── Preview Renderer ─────────────────────────────────────────────────────────
function renderScrapedPreview(data: Partial<Question>) {
  scrapedPreview.classList.remove("hidden");

  const badge = document.getElementById("preview-status-badge") as HTMLSpanElement;
  badge.textContent = data.status || "Unattempted";
  badge.className = `preview-badge ${statusClassName(data.status)}`;

  const speedEl = document.getElementById("preview-speed") as HTMLSpanElement;
  speedEl.textContent = data.speedClassification || "—";

  const qEl = document.getElementById("preview-question") as HTMLDivElement;
  setSafeHtml(qEl, data.questionText || "—");

  const userAnsEl = document.getElementById("preview-user-ans") as HTMLSpanElement;
  setSafeHtml(userAnsEl, data.userAnswer || "—");

  const correctAnsEl = document.getElementById("preview-correct-ans") as HTMLSpanElement;
  setSafeHtml(correctAnsEl, data.correctAnswer || "—");

  const userTimeEl = document.getElementById("preview-user-time") as HTMLElement;
  userTimeEl.textContent = data.rawUserTime ? `${data.rawUserTime} (${data.userTimeSecs}s)` : "—";

  const avgTimeEl = document.getElementById("preview-avg-time") as HTMLElement;
  avgTimeEl.textContent = data.rawAvgTime ? `${data.rawAvgTime} (${data.avgTimeSecs}s)` : "—";

  const solContainer = document.getElementById("preview-solution-container") as HTMLDivElement;
  const solEl = document.getElementById("preview-solution") as HTMLDivElement;
  if (solContainer && solEl) {
    if (data.solution) {
      solContainer.classList.remove("hidden");
      setSafeHtml(solEl, data.solution);
    } else {
      solContainer.classList.add("hidden");
      solEl.innerHTML = "";
    }
  }

  // Pre-fill fields if topic or section were classified
  if (data.section) {
    selSection.value = data.section;
  }
  if (data.topic && data.topic !== "General") {
    inpTopic.value = data.topic;
  }
  const noteImagesEl = document.getElementById("preview-note-images");
  if (data.note) {
    const { text, imagesHtml } = splitNote(data.note);
    inpNote.value = mergeNotes(inpNote.value, text);
    if (noteImagesEl) {
      setSafeHtml(noteImagesEl, imagesHtml || "");
    }
  } else {
    if (noteImagesEl) {
      noteImagesEl.innerHTML = "";
    }
  }

  // Trigger MathJax rendering
  const win = window as any;
  if (win.MathJax && win.MathJax.typesetPromise) {
    win.MathJax.typesetPromise([scrapedPreview]).catch((err: any) =>
      console.error("MathJax error:", err)
    );
  }
}

// ─── Error Tag Selection ──────────────────────────────────────────────────────
const tagDescriptions: { [key: string]: string } = {
  C: "Conceptual gap — you didn't know the concept.",
  S: "Speed issue — took too long or rushed.",
  A: "Attention slip — you knew it but made a careless error.",
  G: "Guess — you were uncertain and guessed.",
};

document.querySelectorAll(".tag-btn[data-tag]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tag = (btn as HTMLElement).dataset.tag;
    if (!tag) return;

    if (selectedTag === tag) {
      selectedTag = null;
      btn.classList.remove("active");
      tagHint.textContent = "Select a tag to categorize the error type.";
    } else {
      selectedTag = tag;
      document.querySelectorAll(".tag-btn[data-tag]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      tagHint.textContent = tagDescriptions[tag] || "";
    }
    checkSaveReady();
  });
});

function checkSaveReady() {
  btnSave.disabled = !scrapedData;
}

// ─── Save Question ────────────────────────────────────────────────────────────
btnSave?.addEventListener("click", async () => {
  if (!scrapedData) return;

  btnSave.disabled = true;
  btnSave.textContent = "Saving…";

  // Recombine note textarea value with scraped note images
  const { imagesHtml } = splitNote(scrapedData.note);
  const textNote = inpNote.value.trim();
  let finalNote = textNote;
  if (imagesHtml) {
    finalNote = `Question image(s):\n${imagesHtml}\n\n${textNote}`.trim();
  }

  const payload = {
    ...scrapedData,
    section: selSection.value || "Quantitative Aptitude",
    topic: inpTopic.value.trim() || "General",
    errorTag: selectedTag || null,
    note: finalNote,
    source: "popup",
  };

  const res = await sendBg(MessageAction.SAVE_QUESTION, payload);

  if (res?.success) {
    showStatus("✅ Question saved successfully!", "success");
    resetForm();
    updateAccuracy();
  } else {
    showStatus("❌ Failed to save. Try again.", "error");
  }

  btnSave.textContent = "💾 Save Question";
  btnSave.disabled = true;
});

function resetForm() {
  scrapedData = null;
  selectedTag = null;
  scrapedPreview.classList.add("hidden");
  document.querySelectorAll(".tag-btn[data-tag]").forEach((b) => b.classList.remove("active"));
  tagHint.textContent = "Select a tag to categorize the error type.";
  inpNote.value = "";
  inpTopic.value = "";
  selSection.value = "";
  btnSave.disabled = true;
  const noteImagesEl = document.getElementById("preview-note-images");
  if (noteImagesEl) {
    noteImagesEl.innerHTML = "";
  }
  const solContainer = document.getElementById("preview-solution-container") as HTMLDivElement;
  const solEl = document.getElementById("preview-solution") as HTMLDivElement;
  if (solContainer) solContainer.classList.add("hidden");
  if (solEl) solEl.innerHTML = "";
}

// ─── Recent Questions ─────────────────────────────────────────────────────────
async function loadRecentQuestions() {
  const today = toLocalDateKey();
  const res = await sendBg(MessageAction.GET_QUESTIONS, { filters: { date: today } });
  const list = document.getElementById("recent-list") as HTMLDivElement;

  if (!res?.success || !res.questions || res.questions.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">📋</span>
        <p>No questions saved today yet.</p>
      </div>`;
    return;
  }

  list.innerHTML = res.questions
    .map((q: Question) => {
      const safeTag = tagClassName(q.errorTag);
      const { text, imagesHtml } = splitNote(q.note);
      const hasNote = text || imagesHtml;
      const noteHtml = hasNote
        ? `<div class="recent-note">
             ${text ? `<div class="recent-note-text">${sanitizeHtml(text)}</div>` : ""}
             ${imagesHtml ? `<div class="recent-note-images">${sanitizeHtml(imagesHtml)}</div>` : ""}
           </div>`
        : "";

      return `
    <div class="recent-item">
      <div class="recent-row">
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="status-dot ${statusClassName(q.status)}"></span>
          <span class="recent-section">${sanitizeHtml(q.section || "—")}</span>
        </div>
        <div style="display:flex;gap:5px;">
          ${q.errorTag ? `<span class="tag-pill ${safeTag}">${sanitizeHtml(q.errorTag)}</span>` : '<span class="tag-pill none">—</span>'}
        </div>
      </div>
      <div class="recent-question">${sanitizeHtml(q.questionText || "—")}</div>
      ${noteHtml}
      <div class="recent-row">
        <span class="recent-topic">${sanitizeHtml(q.topic || "")}</span>
        <span style="font-size:11px;color:var(--text-muted);">${sanitizeHtml(q.speedClassification || "")}</span>
      </div>
    </div>
  `;
    })
    .join("");

  // Trigger MathJax rendering for recent list
  const win = window as any;
  if (win.MathJax && win.MathJax.typesetPromise) {
    win.MathJax.typesetPromise([list]).catch((err: any) => console.error("MathJax error:", err));
  }
}

// ─── Open Dashboard ───────────────────────────────────────────────────────────
btnDashboard?.addEventListener("click", () => {
  if (typeof chrome !== "undefined" && chrome.tabs) {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard/dashboard.html") });
  }
});

// ─── Debug DOM ────────────────────────────────────────────────────────────────
const btnDebugDOM = document.getElementById("btn-debug-dom");
btnDebugDOM?.addEventListener("click", async () => {
  try {
    if (typeof chrome === "undefined" || !chrome.tabs) {
      throw new Error("Chrome tabs API not available");
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab.");

    const response = await sendTabMessageWithRetry(tab.id, MessageAction.DUMP_DOM);
    if (!response?.success) throw new Error(response?.error || "No response from content script.");

    const data = response.data;

    console.log("====== DOM DIAGNOSTICS DUMP ======");
    console.log("URL:", data.url);
    console.log("Title:", data.title);
    console.log("\n── Interesting Elements (matching question/option/solution/time/status) ──");
    console.table(data.interestingElements);
    console.log("\n── All Classes on Page ──");
    console.log(data.classesOnPage.join(", "));
    console.log("\n── Full Page Text (first 3000 characters) ──");
    console.log(data.fullText);

    showStatus("✅ Diagnostics logged. Right-click popup -> Inspect -> Console.", "success");
  } catch (err: any) {
    showStatus(`❌ ${err.message}`, "error");
  }
});

// ─── Initialization ───────────────────────────────────────────────────────────
updateAccuracy();
