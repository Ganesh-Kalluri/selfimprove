/**
 * db-io.ts — Centralized .mctdb Export & Import Engine
 */

import { Question, Settings } from "../common/types";
import { logger } from "../common/logger";
import { sendBg } from "../common/sendBg";
import { MessageAction } from "../common/messages";

export interface MctdbData {
  schemaVersion: number;
  exportedAt: string;
  appVersion?: string;
  totalQuestions: number;
  questions: Question[];
  settings?: Settings;
  unembeddedImages?: string[];
}

export interface ImportResult {
  success: boolean;
  questions?: Question[];
  conflicts?: { existing: Question; imported: Question }[];
  settings?: Settings;
  error?: string;
}

// Helper to download a blob
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Convert image URL to base64
async function fetchAsBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP status ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Extract and embed images from HTML content
async function embedImagesInHtml(
  html: string,
  unembeddedImages: Set<string>,
  onProgress?: (msg: string) => void
): Promise<string> {
  if (!html || !html.includes("<img")) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const imgs = doc.querySelectorAll("img");

  for (const img of imgs) {
    const src = img.getAttribute("src");
    if (src && !src.startsWith("data:") && !src.startsWith("blob:")) {
      try {
        if (onProgress) onProgress(`Embedding image: ${src.substring(0, 50)}...`);
        const base64 = await fetchAsBase64(src);
        img.setAttribute("src", base64);
      } catch (err: any) {
        logger.warn("DB-IO", `Failed to embed image ${src}: ${err.message}`);
        unembeddedImages.add(src);
      }
    }
  }
  return doc.body.innerHTML;
}

/**
 * Exports the selected questions (with option C image embedding) as a .mctdb file
 */
export async function exportMctdb(
  questions: Question[],
  onProgress?: (msg: string) => void
): Promise<void> {
  logger.info("DB-IO", `Starting .mctdb export for ${questions.length} questions`);
  const unembeddedSet = new Set<string>();

  // Clone questions to avoid modifying state
  const exportedQuestions: Question[] = [];

  for (let i = 0; i < questions.length; i++) {
    const q = { ...questions[i] };
    if (onProgress) {
      onProgress(`Processing question ${i + 1} of ${questions.length}...`);
    }

    if (q.note) {
      q.note = await embedImagesInHtml(q.note, unembeddedSet, onProgress);
    }
    if (q.questionText) {
      q.questionText = await embedImagesInHtml(q.questionText, unembeddedSet, onProgress);
    }
    if (q.solution) {
      q.solution = await embedImagesInHtml(q.solution, unembeddedSet, onProgress);
    }

    exportedQuestions.push(q);
  }

  // Fetch settings from background
  const settingsRes = await sendBg(MessageAction.GET_SETTINGS);
  const settings = settingsRes?.success ? settingsRes.settings : undefined;

  const payload: MctdbData = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    appVersion: "2.0.0",
    totalQuestions: exportedQuestions.length,
    questions: exportedQuestions,
    settings,
    unembeddedImages: Array.from(unembeddedSet),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/octet-stream",
  });
  
  const today = new Date().toISOString().split("T")[0];
  downloadBlob(blob, `MCT_Backup_${today}.mctdb`);
  logger.info("DB-IO", `Successfully exported ${questions.length} questions to .mctdb`);
}

/**
 * Validates and normalizes imported MCTDB JSON payload, running v1->v2 migrations if necessary.
 */
export function validateAndMigrateImport(data: any): MctdbData {
  if (!data || typeof data !== "object") {
    throw new Error("Invalid import payload: not an object");
  }

  const schemaVersion = typeof data.schemaVersion === "number" ? data.schemaVersion : 1;
  const questions: Question[] = [];

  const rawQuestions = Array.isArray(data.questions)
    ? data.questions
    : Array.isArray(data.mct_questions)
    ? data.mct_questions
    : [];

  for (const raw of rawQuestions) {
    if (!raw || typeof raw !== "object") continue;

    // Migrate v1 to v2 or normalize fields
    const id = typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : `q_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const savedAt = typeof raw.savedAt === "string" && !isNaN(Date.parse(raw.savedAt))
      ? raw.savedAt
      : new Date().toISOString();

    const date = typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? raw.date
      : savedAt.split("T")[0];

    const questionText = typeof raw.questionText === "string" ? raw.questionText : "";
    const userAnswer = typeof raw.userAnswer === "string" ? raw.userAnswer : "Not Attempted";
    const correctAnswer = typeof raw.correctAnswer === "string" ? raw.correctAnswer : "[Could not extract answer]";

    const status = (raw.status === "Correct" || raw.status === "Incorrect" || raw.status === "Unattempted")
      ? raw.status
      : "Unattempted";

    const errorTag = (raw.errorTag === "C" || raw.errorTag === "S" || raw.errorTag === "A" || raw.errorTag === "G")
      ? raw.errorTag
      : null;

    const difficulty = (raw.difficulty === "Easy" || raw.difficulty === "Medium" || raw.difficulty === "Hard")
      ? raw.difficulty
      : "Medium";

    const q: Question = {
      id,
      savedAt,
      date,
      questionText,
      userAnswer,
      correctAnswer,
      rawUserTime: typeof raw.rawUserTime === "string" ? raw.rawUserTime : null,
      rawAvgTime: typeof raw.rawAvgTime === "string" ? raw.rawAvgTime : null,
      userTimeSecs: typeof raw.userTimeSecs === "number" ? raw.userTimeSecs : null,
      avgTimeSecs: typeof raw.avgTimeSecs === "number" ? raw.avgTimeSecs : null,
      status,
      speedClassification: typeof raw.speedClassification === "string" ? raw.speedClassification : "Unclassified",
      section: typeof raw.section === "string" ? raw.section : "Quantitative Aptitude",
      topic: typeof raw.topic === "string" ? raw.topic : "General",
      errorTag,
      note: typeof raw.note === "string" ? raw.note : "",
      pageUrl: typeof raw.pageUrl === "string" ? raw.pageUrl : "",
      pageTitle: typeof raw.pageTitle === "string" ? raw.pageTitle : "",
      difficulty,
      isDuplicate: typeof raw.isDuplicate === "boolean" ? raw.isDuplicate : false,
      solution: typeof raw.solution === "string" ? raw.solution : undefined,
    };

    questions.push(q);
  }

  return {
    schemaVersion: 2,
    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : new Date().toISOString(),
    totalQuestions: questions.length,
    questions,
    settings: data.settings,
    unembeddedImages: Array.isArray(data.unembeddedImages) ? data.unembeddedImages : [],
  };
}

/**
 * Checks for ID conflicts with existing IndexedDB questions.
 */
export async function detectImportConflicts(importedQuestions: Question[]): Promise<{ existing: Question; imported: Question }[]> {
  const conflicts: { existing: Question; imported: Question }[] = [];
  const getQuestionsRes = await sendBg(MessageAction.GET_QUESTIONS, {});
  const existingQuestions: Question[] = getQuestionsRes?.questions || [];

  const existingMap = new Map<string, Question>();
  for (const eq of existingQuestions) {
    existingMap.set(eq.id, eq);
  }

  for (const iq of importedQuestions) {
    const eq = existingMap.get(iq.id);
    if (eq) {
      conflicts.push({ existing: eq, imported: iq });
    }
  }

  return conflicts;
}

/**
 * Performs pre-import safety backup.
 */
export async function triggerPreImportBackup(): Promise<boolean> {
  logger.info("DB-IO", "Triggering automatic pre-import safety backup");
  const res = await sendBg(MessageAction.CREATE_BACKUP, {
    triggeredBy: "pre-import",
    label: "Auto-Backup before Database Import"
  });
  return !!res?.success;
}

/**
 * Executes the database import with a given conflict resolution strategy and saves settings.
 */
export async function executeImport(
  importedQuestions: Question[],
  strategy: "skip" | "overwrite" | "keep-both",
  conflicts: { existing: Question; imported: Question }[],
  settings?: Settings
): Promise<void> {
  const conflictImportedIds = new Set(conflicts.map(c => c.imported.id));
  const finalQuestionsToSave: Question[] = [];

  // 1. Process non-conflicting questions
  for (const q of importedQuestions) {
    if (!conflictImportedIds.has(q.id)) {
      finalQuestionsToSave.push(q);
    }
  }

  // 2. Process conflicting questions based on strategy
  if (strategy === "overwrite") {
    // Save imported questions (they will overwrite existing ones due to matching ID)
    for (const conflict of conflicts) {
      finalQuestionsToSave.push(conflict.imported);
    }
  } else if (strategy === "keep-both") {
    // Generate new unique ID for imported questions to prevent overwrite
    for (const conflict of conflicts) {
      const renamed: Question = {
        ...conflict.imported,
        id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      };
      finalQuestionsToSave.push(renamed);
    }
  } else {
    // "skip": do nothing for conflicting questions, keeping the existing ones
  }

  // 3. Batch save the final questions list to the database
  if (finalQuestionsToSave.length > 0) {
    for (const q of finalQuestionsToSave) {
      await sendBg(MessageAction.SAVE_QUESTION, { ...q, bypassDupCheck: true });
    }
  }

  // 4. Save settings if provided
  if (settings) {
    await sendBg(MessageAction.SAVE_SETTINGS, settings);
  }

  logger.info("DB-IO", `Successfully imported questions using strategy ${strategy}`);
}
