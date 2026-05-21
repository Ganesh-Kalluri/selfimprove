/**
 * QuestionService.ts — Enterprise Question Domain Service
 * Manages question business logic including intelligent saving, semantic deduplication,
 * multi-strategy conflict resolution on imports, updating tags, and database queries.
 */

import { Question, QuestionFilters, QuestionStatus, ErrorTag, DifficultyRating } from "../common/types";
import { storage } from "./StorageService";
import { intelligence } from "../background/intelligence";
import { normalizeForDupCheck, checkFuzzyMatch, getQuestionImages, hasIdenticalImages } from "../common/duplicates";
import { toLocalDateKey } from "../common/dates";
import { logger } from "../common/logger";

const VALID_STATUSES = new Set<QuestionStatus>(["Correct", "Incorrect", "Unattempted"]);
const VALID_ERROR_TAGS = new Set<Exclude<ErrorTag, null>>(["C", "S", "A", "G"]);
const VALID_DIFFICULTIES = new Set<DifficultyRating>(["Easy", "Medium", "Hard"]);

export interface ImportResult {
  success: boolean;
  imported: number;
  skipped: number;
  errors: string[];
  conflicts: any[];
  durationMs: number;
}

export class QuestionService {
  /**
   * Intelligently saves a question payload, resolving semantic duplicates by updating the existing
   * record instead of creating duplicates.
   */
  public async saveQuestion(rawPayload: any, source: string): Promise<Question> {
    const questionText = (rawPayload.questionText || "").trim();
    if (!questionText) {
      throw new Error("Invalid question payload: question text is required");
    }

    const bypassDupCheck = !!rawPayload.bypassDupCheck;

    // 1. Fetch all existing questions to check for semantic duplicates
    const existingQuestions = await storage.getQuestions();
    const cleanNewText = normalizeForDupCheck(questionText);
    const newImages = getQuestionImages({
      questionText,
      note: rawPayload.note || ""
    });

    let existingDuplicate: Question | null = null;

    if (!bypassDupCheck) {
      existingDuplicate = existingQuestions.find((q) => {
        // A. Match identical images
        const existingImages = getQuestionImages(q);
        if (newImages.length > 0 && hasIdenticalImages(newImages, existingImages)) {
          const cleanExistingText = normalizeForDupCheck(q.questionText || "");
          if (cleanNewText.length < 15 || cleanExistingText.length < 15) {
            return true;
          }
          if (checkFuzzyMatch(cleanNewText, cleanExistingText)) {
            return true;
          }
        }
        // B. Fuzzy text match (only if text is meaningful)
        if (cleanNewText.length >= 15) {
          const cleanExistingText = normalizeForDupCheck(q.questionText || "");
          return checkFuzzyMatch(cleanNewText, cleanExistingText);
        }
        return false;
      }) || null;
    }

    // 2. Determine metadata and apply fallback rules
    const payloadSection = (rawPayload.section || "").trim();
    let resolvedSection = "Quantitative Aptitude";
    if (source === "popup" && payloadSection) {
      resolvedSection = payloadSection;
    } else if (existingDuplicate) {
      resolvedSection = existingDuplicate.section || "Quantitative Aptitude";
    } else {
      resolvedSection = payloadSection || "Quantitative Aptitude";
    }

    const autoTopic = intelligence.classifyTopic(questionText, resolvedSection);
    const rawTopic = (rawPayload.topic || "").trim();
    let resolvedTopic = autoTopic;
    if (source === "popup") {
      resolvedTopic = rawTopic && rawTopic !== "General" ? rawTopic : autoTopic;
    } else if (existingDuplicate) {
      resolvedTopic =
        existingDuplicate.topic && existingDuplicate.topic !== "General"
          ? existingDuplicate.topic
          : autoTopic;
    } else {
      resolvedTopic = rawTopic && rawTopic !== "General" ? rawTopic : autoTopic;
    }

    const userTimeSecs = this.readNullableNumber(rawPayload.userTimeSecs);
    const avgTimeSecs = this.readNullableNumber(rawPayload.avgTimeSecs);
    const estimatedDiff = intelligence.estimateDifficulty(userTimeSecs, avgTimeSecs);

    const rawSavedAt = rawPayload.savedAt;
    const savedAtDate =
      rawSavedAt && !Number.isNaN(new Date(rawSavedAt).getTime())
        ? new Date(rawSavedAt)
        : new Date();
    const savedAt = savedAtDate.toISOString();

    // The core error tagging requirement:
    // If a duplicate exists, update its error tag with the incoming choice.
    let finalErrorTag: ErrorTag = null;
    if (rawPayload.errorTag !== undefined) {
      finalErrorTag = this.normalizeErrorTag(rawPayload.errorTag);
    } else if (existingDuplicate) {
      finalErrorTag = existingDuplicate.errorTag;
    }

    // Merge notes safely to prevent losing historical notes
    const newNote = (rawPayload.note || "").trim();
    const oldNote = existingDuplicate ? existingDuplicate.note : "";
    const finalNote = this.mergeNotesSafely(newNote, oldNote);

    const resolvedId = existingDuplicate
      ? existingDuplicate.id
      : (rawPayload.id || "").trim() || `q_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const questionToSave: Question = {
      id: resolvedId,
      savedAt: existingDuplicate ? existingDuplicate.savedAt : savedAt,
      date: existingDuplicate ? existingDuplicate.date : (this.normalizeDateKey(rawPayload.date) || toLocalDateKey(savedAtDate)),
      questionText,
      userAnswer: (rawPayload.userAnswer || "").trim() || "Not Attempted",
      correctAnswer: (rawPayload.correctAnswer || "").trim() || "[Could not extract answer]",
      rawUserTime: rawPayload.rawUserTime ? String(rawPayload.rawUserTime) : null,
      rawAvgTime: rawPayload.rawAvgTime ? String(rawPayload.rawAvgTime) : null,
      userTimeSecs,
      avgTimeSecs,
      status: this.normalizeStatus(rawPayload.status),
      speedClassification: (rawPayload.speedClassification || "").trim() || "Unclassified",
      section: resolvedSection,
      topic: resolvedTopic,
      errorTag: finalErrorTag,
      note: finalNote,
      pageUrl: (rawPayload.pageUrl || "").trim(),
      pageTitle: (rawPayload.pageTitle || "").trim(),
      difficulty: this.normalizeDifficulty(rawPayload.difficulty, estimatedDiff),
      isDuplicate: false,
      solution: rawPayload.solution ? String(rawPayload.solution).trim() : (existingDuplicate?.solution || undefined)
    };

    await storage.saveQuestion(questionToSave);
    return questionToSave;
  }

  /**
   * Updates fields on an existing question record.
   */
  public async updateQuestion(id: string, updatesPayload: Partial<Question>): Promise<Question> {
    const existingQ = await storage.getQuestionById(id);
    if (!existingQ) {
      throw new Error(`Question with ID ${id} not found`);
    }

    const updates: Partial<Question> = {};
    if (updatesPayload.questionText !== undefined) {
      updates.questionText = updatesPayload.questionText.trim();
    }
    if (updatesPayload.userAnswer !== undefined) {
      updates.userAnswer = updatesPayload.userAnswer.trim();
    }
    if (updatesPayload.correctAnswer !== undefined) {
      updates.correctAnswer = updatesPayload.correctAnswer.trim();
    }
    if (updatesPayload.section !== undefined) {
      updates.section = updatesPayload.section.trim() || existingQ.section;
    }
    if (updatesPayload.topic !== undefined) {
      updates.topic = updatesPayload.topic.trim() || existingQ.topic;
    }
    if (updatesPayload.status !== undefined) {
      updates.status = this.normalizeStatus(updatesPayload.status);
    }
    if (updatesPayload.errorTag !== undefined) {
      updates.errorTag = this.normalizeErrorTag(updatesPayload.errorTag);
    }
    if (updatesPayload.note !== undefined) {
      updates.note = updatesPayload.note.trim();
    }
    if (updatesPayload.difficulty !== undefined) {
      updates.difficulty = this.normalizeDifficulty(updatesPayload.difficulty, existingQ.difficulty || "Medium");
    }
    if (updatesPayload.solution !== undefined) {
      updates.solution = updatesPayload.solution ? updatesPayload.solution.trim() : undefined;
    }

    const updatedQ: Question = {
      ...existingQ,
      ...updates
    };

    await storage.saveQuestion(updatedQ);
    return updatedQ;
  }

  /**
   * Deletes a question from the database.
   */
  public async deleteQuestion(id: string): Promise<void> {
    await storage.deleteQuestion(id);
  }

  /**
   * Gets a list of questions using optional filter parameters.
   */
  public async getQuestions(filters?: QuestionFilters): Promise<Question[]> {
    return storage.getQuestions(filters);
  }

  /**
   * Imports questions list with conflict resolution strategies (skip, overwrite, keep-both).
   */
  public async importQuestionsWithStrategy(
    questionsToImport: Question[],
    strategy: "skip" | "overwrite" | "keep-both"
  ): Promise<{ imported: number; skipped: number; errors: string[] }> {
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    const existingQuestions = await storage.getQuestions();
    const existingMap = new Map<string, Question>();
    for (const q of existingQuestions) {
      existingMap.set(q.id, q);
    }

    const toSave: Question[] = [];

    for (const incoming of questionsToImport) {
      if (!incoming.id || !incoming.questionText) {
        errors.push(`Skipped malformed question without ID or text`);
        continue;
      }

      const existing = existingMap.get(incoming.id);
      if (existing) {
        if (strategy === "skip") {
          skipped++;
          continue;
        } else if (strategy === "overwrite") {
          toSave.push(incoming);
          imported++;
        } else if (strategy === "keep-both") {
          const uniqueId = `q_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
          const renamed = { ...incoming, id: uniqueId };
          toSave.push(renamed);
          imported++;
        }
      } else {
        toSave.push(incoming);
        imported++;
      }
    }

    if (toSave.length > 0) {
      await storage.saveQuestionsBatch(toSave);
    }

    return { imported, skipped, errors };
  }

  // Helper validation & normalization methods
  private readNullableNumber(value: any): number | null {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  private normalizeErrorTag(value: any): ErrorTag {
    return typeof value === "string" && VALID_ERROR_TAGS.has(value as any)
      ? (value as Exclude<ErrorTag, null>)
      : null;
  }

  private normalizeStatus(value: any): QuestionStatus {
    return typeof value === "string" && VALID_STATUSES.has(value as any)
      ? (value as QuestionStatus)
      : "Unattempted";
  }

  private normalizeDifficulty(value: any, fallback: DifficultyRating): DifficultyRating {
    return typeof value === "string" && VALID_DIFFICULTIES.has(value as any)
      ? (value as DifficultyRating)
      : fallback;
  }

  private normalizeDateKey(value: any): string | null {
    if (typeof value !== "string") return null;
    const text = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
  }

  private mergeNotesSafely(newNote: string, oldNote: string): string {
    const cleanNew = newNote.trim();
    const cleanOld = oldNote.trim();
    if (!cleanNew) return cleanOld;
    if (!cleanOld) return cleanNew;
    if (cleanOld.includes(cleanNew)) return cleanOld;
    if (cleanNew.includes(cleanOld)) return cleanNew;
    return `${cleanOld}\n\n${cleanNew}`;
  }
}

export const questionService = new QuestionService();
