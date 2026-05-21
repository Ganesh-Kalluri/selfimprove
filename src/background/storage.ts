/**
 * storage.ts — Robust IndexedDB Storage Manager for MCTracker
 * Handles CRUD operations, filtering, and legacy chrome.storage.local migration.
 */

import { Question, QuestionFilters, TelemetryLog, ScreenSession, BackupSnapshot, HealthReport, PaginatedResult, Settings, ChangelogEntry } from "../common/types";
import { logger } from "../common/logger";
import { Profiler } from "../common/utils";
import { markDynamicDuplicates } from "../common/duplicates";

const DB_NAME = "MCTrackerDB";
const DB_VERSION = 2;
const STORE_QUESTIONS = "questions";
const STORE_LOGS = "logs";
const STORE_SESSIONS = "sessions";
const STORE_SNAPSHOTS = "snapshots";
const STORE_CHANGELOG = "changelog";

export class StorageManager {
  private db: IDBDatabase | null = null;

  /**
   * Initializes the IndexedDB database.
   */
  public async initDB(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      // Self-contained environment check for unit tests (e.g. Node vs browser environment)
      const indexedDBObj: IDBFactory | undefined =
        typeof indexedDB !== "undefined"
          ? indexedDB
          : (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      if (!indexedDBObj) {
        const errMsg = "IndexedDB is not supported in this environment.";
        logger.error("STORAGE", errMsg);
        reject(new Error(errMsg));
        return;
      }

      const request = indexedDBObj.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        const error = request.error;
        logger.error("STORAGE", "Failed to open IndexedDB", error?.message);
        reject(error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        logger.info("STORAGE", "IndexedDB opened successfully");
        resolve(this.db!);
      };

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = request.result;
        logger.info(
          "STORAGE",
          `Database upgrade required (Version ${event.oldVersion} -> ${event.newVersion})`
        );

        // Create questions object store
        if (!db.objectStoreNames.contains(STORE_QUESTIONS)) {
          const questionStore = db.createObjectStore(STORE_QUESTIONS, { keyPath: "id" });
          questionStore.createIndex("date", "date", { unique: false });
          questionStore.createIndex("section", "section", { unique: false });
          questionStore.createIndex("status", "status", { unique: false });
          questionStore.createIndex("errorTag", "errorTag", { unique: false });
          questionStore.createIndex("savedAt", "savedAt", { unique: false });
          questionStore.createIndex("topic", "topic", { unique: false });
          logger.info("STORAGE", `Created '${STORE_QUESTIONS}' store with indexes`);
        }

        // Create logs object store
        if (!db.objectStoreNames.contains(STORE_LOGS)) {
          db.createObjectStore(STORE_LOGS, { keyPath: "id" });
          logger.info("STORAGE", `Created '${STORE_LOGS}' store`);
        }

        // Create sessions object store
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          const sessionsStore = db.createObjectStore(STORE_SESSIONS, { keyPath: "id" });
          sessionsStore.createIndex("date", "date", { unique: false });
          sessionsStore.createIndex("startTime", "startTime", { unique: false });
          logger.info("STORAGE", `Created '${STORE_SESSIONS}' store`);
        }

        // Create snapshots object store
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          const snapshotsStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: "id" });
          snapshotsStore.createIndex("createdAt", "createdAt", { unique: false });
          logger.info("STORAGE", `Created '${STORE_SNAPSHOTS}' store`);
        }

        // Create changelog object store
        if (!db.objectStoreNames.contains(STORE_CHANGELOG)) {
          const changelogStore = db.createObjectStore(STORE_CHANGELOG, { keyPath: "id" });
          changelogStore.createIndex("questionId", "questionId", { unique: false });
          logger.info("STORAGE", `Created '${STORE_CHANGELOG}' store`);
        }
      };
    });
  }

  /**
   * Helper to execute IndexedDB store operations inside a promise-wrapped transaction.
   */
  private async getStore(
    storeName: string,
    mode: IDBTransactionMode = "readonly"
  ): Promise<IDBObjectStore> {
    const db = await this.initDB();
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  /**
   * Saves or updates a question in the store.
   */
  public async saveQuestion(question: Question): Promise<void> {
    return Profiler.profileAsync(
      `saveQuestion_${question.id}`,
      async () => {
        const existing = await this.getQuestionById(question.id);
        const changeType = existing ? "updated" : "created";

        const db = await this.initDB();
        const transaction = db.transaction([STORE_QUESTIONS, STORE_CHANGELOG], "readwrite");
        const qStore = transaction.objectStore(STORE_QUESTIONS);
        const cStore = transaction.objectStore(STORE_CHANGELOG);

        return new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => {
            logger.info("STORAGE", `Successfully saved question: ${question.id}`);
            resolve();
          };
          transaction.onerror = (event) => {
            const error = (event.target as any).error;
            logger.error("STORAGE", `Failed to save question: ${question.id}`, error?.message);
            reject(error);
          };

          qStore.put(question);

          const changelogEntry: ChangelogEntry = {
            id: "chg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9),
            timestamp: new Date().toISOString(),
            questionId: question.id,
            changeType,
            previousState: existing || undefined
          };
          cStore.put(changelogEntry);
        });
      },
      "STORAGE"
    );
  }

  /**
   * Batch insert or update multiple questions.
   */
  public async saveQuestionsBatch(questions: Question[]): Promise<void> {
    if (questions.length === 0) return;
    const db = await this.initDB();
    const transaction = db.transaction([STORE_QUESTIONS, STORE_CHANGELOG], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    const cStore = transaction.objectStore(STORE_CHANGELOG);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE", `Successfully batch-saved ${questions.length} questions`);
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE", "Batch save transaction failed", error?.message);
        reject(error);
      };

      for (const q of questions) {
        qStore.put(q);
        const changelogEntry: ChangelogEntry = {
          id: "chg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9),
          timestamp: new Date().toISOString(),
          questionId: q.id,
          changeType: "created"
        };
        cStore.put(changelogEntry);
      }
    });
  }

  /**
   * Retrieves a question by ID.
   */
  public async getQuestionById(id: string): Promise<Question | null> {
    const store = await this.getStore(STORE_QUESTIONS, "readonly");
    return new Promise((resolve, reject) => {
      const request = store.get(id);
      request.onsuccess = () => {
        resolve(request.result || null);
      };
      request.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE", `Failed to retrieve question: ${id}`, error?.message);
        reject(error);
      };
    });
  }

  /**
   * Retrieves all questions matching optional filter constraints.
   */
  public async getQuestions(filters?: QuestionFilters): Promise<Question[]> {
    return Profiler.profileAsync(
      "getQuestions_filtered",
      async () => {
        const store = await this.getStore(STORE_QUESTIONS, "readonly");
        return new Promise<Question[]>((resolve, reject) => {
          const request = store.getAll();

          request.onsuccess = () => {
            let results: Question[] = request.result || [];
            results = markDynamicDuplicates(results);

            if (filters) {
              if (filters.status && filters.status.length > 0) {
                results = results.filter((q) => filters.status!.includes(q.status));
              }
              if (filters.section) {
                results = results.filter((q) => q.section === filters.section);
              }
              if (filters.errorTag !== undefined) {
                results = results.filter((q) => q.errorTag === filters.errorTag);
              }
              if (filters.date) {
                results = results.filter((q) => q.date === filters.date);
              }
              if (filters.dateFrom) {
                results = results.filter((q) => q.date >= filters.dateFrom!);
              }
              if (filters.dateTo) {
                results = results.filter((q) => q.date <= filters.dateTo!);
              }
              if (filters.search) {
                const s = filters.search.toLowerCase();
                results = results.filter(
                  (q) =>
                    (q.questionText || "").toLowerCase().includes(s) ||
                    (q.topic || "").toLowerCase().includes(s) ||
                    (q.section || "").toLowerCase().includes(s)
                );
              }
            }

            // Sort by savedAt descending
            results.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
            resolve(results);
          };

          request.onerror = (event) => {
            const error = (event.target as any).error;
            logger.error("STORAGE", "Failed to retrieve questions", error?.message);
            reject(error);
          };
        });
      },
      "STORAGE"
    );
  }

  /**
   * Deletes a question by ID.
   */
  public async deleteQuestion(id: string): Promise<void> {
    const existing = await this.getQuestionById(id);
    if (!existing) return;

    const db = await this.initDB();
    const transaction = db.transaction([STORE_QUESTIONS, STORE_CHANGELOG], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    const cStore = transaction.objectStore(STORE_CHANGELOG);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE", `Successfully deleted question: ${id}`);
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE", `Failed to delete question: ${id}`, error?.message);
        reject(error);
      };

      qStore.delete(id);

      const changelogEntry: ChangelogEntry = {
        id: "chg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        questionId: id,
        changeType: "deleted",
        previousState: existing
      };
      cStore.put(changelogEntry);
    });
  }

  /**
   * Persists a telemetry log to IndexedDB.
   */
  public async saveLog(log: TelemetryLog): Promise<void> {
    try {
      const store = await this.getStore(STORE_LOGS, "readwrite");
      return new Promise<void>((resolve) => {
        const request = store.put(log);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve(); // Silently catch log failures to prevent infinite loops
      });
    } catch (_) {
      // Ignore database errors during log saves
    }
  }

  /**
   * Retrieves all logs from IndexedDB.
   */
  public async getLogs(): Promise<TelemetryLog[]> {
    try {
      const store = await this.getStore(STORE_LOGS, "readonly");
      return new Promise<TelemetryLog[]>((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = (e) => reject((e.target as any).error);
      });
    } catch (_e) {
      return [];
    }
  }

  /**
   * Clears all object stores.
   */
  public async clearAllData(): Promise<void> {
    const db = await this.initDB();
    const transaction = db.transaction(
      [STORE_QUESTIONS, STORE_LOGS, STORE_SESSIONS, STORE_SNAPSHOTS, STORE_CHANGELOG],
      "readwrite"
    );
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    const lStore = transaction.objectStore(STORE_LOGS);
    const sStore = transaction.objectStore(STORE_SESSIONS);
    const snapStore = transaction.objectStore(STORE_SNAPSHOTS);
    const changeStore = transaction.objectStore(STORE_CHANGELOG);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE", "Cleared all IndexedDB data stores successfully");
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE", "Failed to clear data stores", error?.message);
        reject(error);
      };

      qStore.clear();
      lStore.clear();
      sStore.clear();
      snapStore.clear();
      changeStore.clear();
    });
  }

  /**
   * Legacy Data Migration Pipeline
   * Imports questions safely from chrome.storage.local to IndexedDB questions store.
   * Leverages backup mechanism to ensure zero data loss.
   */
  public async migrateLegacyData(): Promise<void> {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
      logger.info(
        "STORAGE",
        "Skipping migration: No extension storage API detected (unit test mode)"
      );
      return;
    }

    return new Promise<void>((resolve) => {
      chrome.storage.local.get(["mct_questions"], async (result) => {
        const legacyQuestions: Question[] = result.mct_questions;

        if (!legacyQuestions || !Array.isArray(legacyQuestions) || legacyQuestions.length === 0) {
          logger.info("STORAGE", "No legacy questions found to migrate");
          resolve();
          return;
        }

        logger.info(
          "STORAGE",
          `Found ${legacyQuestions.length} legacy questions. Starting migration...`
        );

        try {
          // 1. Create a safety backup in chrome.storage.local
          await new Promise<void>((res, rej) => {
            chrome.storage.local.set({ mct_questions_backup: legacyQuestions }, () => {
              if (chrome.runtime.lastError) {
                rej(new Error(chrome.runtime.lastError.message));
              } else {
                logger.info(
                  "STORAGE",
                  "Migration backup created successfully in chrome.storage.local"
                );
                res();
              }
            });
          });

          // 2. Write legacy questions to IndexedDB questions store
          await this.saveQuestionsBatch(legacyQuestions);

          // 3. Delete the original key from local storage
          await new Promise<void>((res) => {
            chrome.storage.local.remove(["mct_questions"], () => {
              logger.info(
                "STORAGE",
                "Flushed legacy 'mct_questions' key from chrome.storage.local"
              );
              res();
            });
          });

          logger.info(
            "STORAGE",
            "Legacy data migration successfully finalized with zero data loss"
          );
        } catch (err: any) {
          logger.error("STORAGE", "Legacy migration failed", err.message || err);
        } finally {
          resolve();
        }
      });
    });
  }

  /**
   * Retrieves paginated results of filtered questions.
   */
  public async getQuestionsPaginated(
    page: number,
    pageSize: number,
    filters?: QuestionFilters
  ): Promise<PaginatedResult<Question>> {
    const all = await this.getQuestions(filters);
    const total = all.length;
    const totalPages = Math.ceil(total / pageSize) || 1;
    const items = all.slice(page * pageSize, (page + 1) * pageSize);
    return {
      items,
      total,
      page,
      pageSize,
      totalPages
    };
  }

  /**
   * Counts questions matching filters.
   */
  public async countQuestions(filters?: QuestionFilters): Promise<number> {
    const all = await this.getQuestions(filters);
    return all.length;
  }

  /**
   * Creates a backup snapshot in IndexedDB.
   */
  public async createBackupSnapshot(
    triggeredBy: BackupSnapshot["triggeredBy"],
    settings: Settings,
    label?: string
  ): Promise<BackupSnapshot> {
    const questions = await this.getQuestions();
    const snapshot: BackupSnapshot = {
      id: "snap_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
      questionCount: questions.length,
      questions,
      settings,
      triggeredBy,
      label
    };

    const store = await this.getStore(STORE_SNAPSHOTS, "readwrite");
    return new Promise<BackupSnapshot>((resolve, reject) => {
      const request = store.put(snapshot);
      request.onsuccess = () => {
        logger.info("STORAGE", `Created backup snapshot: ${snapshot.id}`);
        resolve(snapshot);
      };
      request.onerror = (event) => {
        const error = (event.target as any).error;
        reject(error);
      };
    });
  }

  /**
   * Retrieves all backup snapshots, ordered by creation time descending.
   */
  public async getSnapshots(): Promise<BackupSnapshot[]> {
    const store = await this.getStore(STORE_SNAPSHOTS, "readonly");
    return new Promise<BackupSnapshot[]>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        const results: BackupSnapshot[] = request.result || [];
        results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(results);
      };
      request.onerror = (event) => {
        const error = (event.target as any).error;
        reject(error);
      };
    });
  }

  /**
   * Restores database content from a snapshot ID.
   */
  public async restoreFromSnapshot(snapshotId: string): Promise<BackupSnapshot> {
    const db = await this.initDB();
    const snapshotsStore = await this.getStore(STORE_SNAPSHOTS, "readonly");
    const snapshot: BackupSnapshot | null = await new Promise((resolve, reject) => {
      const request = snapshotsStore.get(snapshotId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = (event) => reject((event.target as any).error);
    });

    if (!snapshot) {
      throw new Error(`Snapshot ${snapshotId} not found`);
    }

    const transaction = db.transaction([STORE_QUESTIONS], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);

    return new Promise<BackupSnapshot>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE", `Successfully restored from snapshot: ${snapshotId}`);
        resolve(snapshot);
      };
      transaction.onerror = (event) => {
        reject((event.target as any).error);
      };

      qStore.clear();
      for (const q of snapshot.questions) {
        qStore.put(q);
      }
    });
  }

  /**
   * Saves a screen session.
   */
  public async saveSession(session: ScreenSession): Promise<void> {
    const store = await this.getStore(STORE_SESSIONS, "readwrite");
    return new Promise<void>((resolve, reject) => {
      const request = store.put(session);
      request.onsuccess = () => resolve();
      request.onerror = (event) => reject((event.target as any).error);
    });
  }

  /**
   * Retrieves screen sessions within a date range.
   */
  public async getSessions(dateFrom?: string, dateTo?: string): Promise<ScreenSession[]> {
    const store = await this.getStore(STORE_SESSIONS, "readonly");
    return new Promise<ScreenSession[]>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        let results: ScreenSession[] = request.result || [];
        if (dateFrom) {
          results = results.filter((s) => s.date >= dateFrom);
        }
        if (dateTo) {
          results = results.filter((s) => s.date <= dateTo);
        }
        results.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
        resolve(results);
      };
      request.onerror = (event) => reject((event.target as any).error);
    });
  }

  /**
   * Generates a health audit report for the database.
   */
  public async getHealthReport(): Promise<HealthReport> {
    const store = await this.getStore(STORE_QUESTIONS, "readonly");
    return new Promise<HealthReport>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        const questions: Question[] = request.result || [];
        const duplicateIds: string[] = [];
        const brokenImageRefs: string[] = [];
        const missingFields: { id: string; fields: string[] }[] = [];

        // Note: IndexedDB keys are unique, but we check duplicate IDs based on internal fields or tracking maps
        const seenIds = new Set<string>();
        const dupCheck = new Set<string>();
        
        for (const q of questions) {
          if (dupCheck.has(q.id)) {
            duplicateIds.push(q.id);
          } else {
            dupCheck.add(q.id);
          }

          const missing: string[] = [];
          if (!q.questionText || q.questionText.trim() === "") missing.push("questionText");
          if (!q.status || q.status.trim() === "") missing.push("status");
          if (!q.section || q.section.trim() === "") missing.push("section");
          if (missing.length > 0) {
            missingFields.push({ id: q.id, fields: missing });
          }

          if (q.note) {
            const imgRegex = /<img[^>]+src=["']([^"']*)["']/gi;
            let match;
            while ((match = imgRegex.exec(q.note)) !== null) {
              const src = match[1];
              if (!src || src.trim() === "" || src === "undefined" || src === "null") {
                brokenImageRefs.push(q.id);
                break;
              }
            }
          }
        }

        const dupesCount = duplicateIds.length;
        const brokenCount = brokenImageRefs.length;
        const missingCount = missingFields.length;

        let score = 100 - (dupesCount * 10) - (brokenCount * 5) - (missingCount * 3);
        score = Math.max(0, Math.min(100, score));

        resolve({
          totalQuestions: questions.length,
          duplicateIds,
          brokenImageRefs,
          missingFields,
          score,
          checkedAt: new Date().toISOString()
        });
      };
      request.onerror = (event) => reject((event.target as any).error);
    });
  }

  /**
   * Auto-repairs database issues.
   */
  public async repairDatabase(): Promise<{ fixed: number }> {
    const db = await this.initDB();
    const store = await this.getStore(STORE_QUESTIONS, "readonly");
    const questions: Question[] = await new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = (event) => reject((event.target as any).error);
    });

    let fixedCount = 0;
    const idMap = new Map<string, Question>();

    // Dedup questions (by keeping latest savedAt)
    for (const q of questions) {
      const existing = idMap.get(q.id);
      if (!existing) {
        idMap.set(q.id, q);
      } else {
        fixedCount++;
        const timeExisting = new Date(existing.savedAt || 0).getTime();
        const timeCurrent = new Date(q.savedAt || 0).getTime();
        if (timeCurrent > timeExisting) {
          idMap.set(q.id, q);
        }
      }
    }

    const repairedQuestions: Question[] = [];

    // Fill missing fields and strip broken img tags
    for (const [id, q] of idMap.entries()) {
      let isFixed = false;
      const repaired = { ...q };

      if (!repaired.questionText || repaired.questionText.trim() === "") {
        repaired.questionText = "Repaired Question Text";
        isFixed = true;
      }
      if (!repaired.status) {
        repaired.status = "Unattempted";
        isFixed = true;
      }
      if (!repaired.section) {
        repaired.section = "General";
        isFixed = true;
      }
      if (!repaired.topic) {
        repaired.topic = "General";
        isFixed = true;
      }

      if (repaired.note) {
        const originalNote = repaired.note;
        repaired.note = repaired.note.replace(/<img[^>]+src=["'](?:|undefined|null)["'][^>]*>/gi, "");
        if (repaired.note !== originalNote) {
          isFixed = true;
        }
      }

      if (isFixed) {
        fixedCount++;
      }
      repairedQuestions.push(repaired);
    }

    const transaction = db.transaction([STORE_QUESTIONS], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = (event) => reject((event.target as any).error);

      qStore.clear();
      for (const rq of repairedQuestions) {
        qStore.put(rq);
      }
    });

    return { fixed: fixedCount };
  }
}

export const storage = new StorageManager();
