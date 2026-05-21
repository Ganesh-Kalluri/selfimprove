/**
 * StorageService.ts — Enterprise IndexedDB Service
 * Implements a robust storage service featuring sequential schema migrations,
 * an in-memory LRU/TTL caching layer, telemetry database flushes, and full CRUD operations.
 */

import {
  Question,
  QuestionFilters,
  TelemetryLog,
  ScreenSession,
  BackupSnapshot,
  HealthReport,
  PaginatedResult,
  Settings,
  ChangelogEntry
} from "../common/types";
import { logger } from "../common/logger";
import { Profiler } from "../common/utils";
import { markDynamicDuplicates } from "../common/duplicates";
import { AppError, ErrorCategory, ErrorManager } from "../core/ErrorManager";
import { TelemetryEvent, TelemetryService } from "../core/TelemetryService";

const DB_NAME = "MCTrackerDB";
const DB_VERSION = 2;

export const STORE_QUESTIONS = "questions";
export const STORE_LOGS = "logs";
export const STORE_SESSIONS = "sessions";
export const STORE_SNAPSHOTS = "snapshots";
export const STORE_CHANGELOG = "changelog";

// LRU Cache Item structure
interface CacheEntry<V> {
  value: V;
  expiry: number;
  lastAccess: number;
}

/**
 * Robust in-memory Least-Recently-Used (LRU) cache with Time-To-Live (TTL) expiration.
 */
export class LRUTTLCache<K, V> {
  private cache = new Map<K, CacheEntry<V>>();

  constructor(
    private maxSize: number = 100,
    private defaultTtlMs: number = 30000 // default 30 seconds
  ) {}

  /**
   * Retrieves an item from the cache if not expired.
   */
  public get(key: K): V | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }

    entry.lastAccess = Date.now();
    return entry.value;
  }

  /**
   * Sets an item in the cache, performing eviction if the maximum size is reached.
   */
  public set(key: K, value: V, ttlMs: number = this.defaultTtlMs): void {
    if (this.cache.size >= this.maxSize) {
      let oldestKey: K | null = null;
      let oldestAccess = Infinity;

      for (const [k, entry] of this.cache.entries()) {
        if (entry.lastAccess < oldestAccess) {
          oldestAccess = entry.lastAccess;
          oldestKey = k;
        }
      }

      if (oldestKey !== null) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, {
      value,
      expiry: Date.now() + ttlMs,
      lastAccess: Date.now()
    });
  }

  /**
   * Clears the cache contents.
   */
  public clear(): void {
    this.cache.clear();
  }
}

/**
 * Database schema migration definitions.
 */
const SCHEMA_MIGRATIONS: Record<number, (db: IDBDatabase, transaction: IDBTransaction) => void> = {
  1: (db) => {
    if (!db.objectStoreNames.contains(STORE_QUESTIONS)) {
      const questionStore = db.createObjectStore(STORE_QUESTIONS, { keyPath: "id" });
      questionStore.createIndex("date", "date", { unique: false });
      questionStore.createIndex("section", "section", { unique: false });
      questionStore.createIndex("status", "status", { unique: false });
      questionStore.createIndex("errorTag", "errorTag", { unique: false });
      questionStore.createIndex("savedAt", "savedAt", { unique: false });
      questionStore.createIndex("topic", "topic", { unique: false });
    }
  },
  2: (db) => {
    if (!db.objectStoreNames.contains(STORE_LOGS)) {
      db.createObjectStore(STORE_LOGS, { keyPath: "id" });
    }
    if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
      const sessionsStore = db.createObjectStore(STORE_SESSIONS, { keyPath: "id" });
      sessionsStore.createIndex("date", "date", { unique: false });
      sessionsStore.createIndex("startTime", "startTime", { unique: false });
    }
    if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
      const snapshotsStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: "id" });
      snapshotsStore.createIndex("createdAt", "createdAt", { unique: false });
    }
    if (!db.objectStoreNames.contains(STORE_CHANGELOG)) {
      const changelogStore = db.createObjectStore(STORE_CHANGELOG, { keyPath: "id" });
      changelogStore.createIndex("questionId", "questionId", { unique: false });
    }
  }
};

export class StorageService {
  private db: IDBDatabase | null = null;
  private questionsCache = new LRUTTLCache<string, Question[]>(50, 60000); // 1-minute cache
  private queriesCache = new LRUTTLCache<string, any>(100, 30000); // 30-second query cache

  constructor() {
    // Automatically register telemetry storage delegate to flush logs to IndexedDB
    TelemetryService.registerStorageDelegate(async (logs) => {
      await this.saveTelemetryLogsBatch(logs);
    });
  }

  /**
   * Initializes IndexedDB database and executes sequential schema upgrades.
   */
  public async initDB(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const indexedDBObj =
        typeof indexedDB !== "undefined"
          ? indexedDB
          : (globalThis as any).indexedDB;

      if (!indexedDBObj) {
        const errMsg = "IndexedDB is not supported in this environment.";
        logger.error("STORAGE_SERVICE", errMsg);
        reject(new Error(errMsg));
        return;
      }

      const request = indexedDBObj.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        const error = request.error;
        logger.error("STORAGE_SERVICE", "Failed to open IndexedDB", error?.message);
        ErrorManager.handleError(error, ErrorCategory.STORAGE_ERROR, { action: "open_db" });
        reject(error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        logger.info("STORAGE_SERVICE", "IndexedDB opened successfully");
        resolve(this.db!);
      };

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = request.result;
        const oldVer = event.oldVersion;
        const newVer = event.newVersion || DB_VERSION;

        logger.info("STORAGE_SERVICE", `Schema migration required (Version ${oldVer} -> ${newVer})`);

        for (let v = oldVer + 1; v <= newVer; v++) {
          if (SCHEMA_MIGRATIONS[v]) {
            logger.info("STORAGE_SERVICE", `Executing Schema Migration Step: Version ${v}`);
            SCHEMA_MIGRATIONS[v](db, request.transaction!);
          }
        }
      };
    });
  }

  /**
   * Helper to retrieve store reference within a promise-wrapped transaction.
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
   * Saves or updates a question, invalidating in-memory caches.
   */
  public async saveQuestion(question: Question): Promise<void> {
    this.questionsCache.clear();
    this.queriesCache.clear();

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
            logger.info("STORAGE_SERVICE", `Successfully saved question: ${question.id}`);
            resolve();
          };
          transaction.onerror = (event) => {
            const error = (event.target as any).error;
            logger.error("STORAGE_SERVICE", `Failed to save question: ${question.id}`, error?.message);
            ErrorManager.handleError(error, ErrorCategory.STORAGE_ERROR, { questionId: question.id });
            reject(error);
          };

          qStore.put(question);

          const changelogEntry: ChangelogEntry = {
            id: "chg_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
            timestamp: new Date().toISOString(),
            questionId: question.id,
            changeType,
            previousState: existing || undefined
          };
          cStore.put(changelogEntry);
        });
      },
      "STORAGE_SERVICE"
    );
  }

  /**
   * Batch insert or update multiple questions, invalidating in-memory caches.
   */
  public async saveQuestionsBatch(questions: Question[]): Promise<void> {
    if (questions.length === 0) return;
    this.questionsCache.clear();
    this.queriesCache.clear();

    const db = await this.initDB();
    const transaction = db.transaction([STORE_QUESTIONS, STORE_CHANGELOG], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    const cStore = transaction.objectStore(STORE_CHANGELOG);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE_SERVICE", `Successfully batch-saved ${questions.length} questions`);
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE_SERVICE", "Batch save transaction failed", error?.message);
        ErrorManager.handleError(error, ErrorCategory.STORAGE_ERROR, { action: "save_batch", count: questions.length });
        reject(error);
      };

      for (const q of questions) {
        qStore.put(q);
        const changelogEntry: ChangelogEntry = {
          id: "chg_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
          timestamp: new Date().toISOString(),
          questionId: q.id,
          changeType: "created"
        };
        cStore.put(changelogEntry);
      }
    });
  }

  /**
   * Retrieves a single question by ID.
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
        logger.error("STORAGE_SERVICE", `Failed to retrieve question: ${id}`, error?.message);
        reject(error);
      };
    });
  }

  /**
   * Retrieves all questions, serving from LRU cache if available.
   */
  public async getQuestions(filters?: QuestionFilters): Promise<Question[]> {
    const cacheKey = JSON.stringify(filters || {});
    const cached = this.questionsCache.get(cacheKey);
    if (cached) {
      logger.debug("STORAGE_SERVICE", "Serving questions query from LRU Cache");
      return cached;
    }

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

            // Save to LRU cache
            this.questionsCache.set(cacheKey, results);

            resolve(results);
          };

          request.onerror = (event) => {
            const error = (event.target as any).error;
            logger.error("STORAGE_SERVICE", "Failed to retrieve questions", error?.message);
            reject(error);
          };
        });
      },
      "STORAGE_SERVICE"
    );
  }

  /**
   * Deletes a question by ID, invalidating caches.
   */
  public async deleteQuestion(id: string): Promise<void> {
    this.questionsCache.clear();
    this.queriesCache.clear();

    const existing = await this.getQuestionById(id);
    if (!existing) return;

    const db = await this.initDB();
    const transaction = db.transaction([STORE_QUESTIONS, STORE_CHANGELOG], "readwrite");
    const qStore = transaction.objectStore(STORE_QUESTIONS);
    const cStore = transaction.objectStore(STORE_CHANGELOG);

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE_SERVICE", `Successfully deleted question: ${id}`);
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE_SERVICE", `Failed to delete question: ${id}`, error?.message);
        reject(error);
      };

      qStore.delete(id);

      const changelogEntry: ChangelogEntry = {
        id: "chg_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
        timestamp: new Date().toISOString(),
        questionId: id,
        changeType: "deleted",
        previousState: existing
      };
      cStore.put(changelogEntry);
    });
  }

  /**
   * Persists a telemetry log silently.
   */
  public async saveLog(log: TelemetryLog): Promise<void> {
    try {
      const store = await this.getStore(STORE_LOGS, "readwrite");
      await new Promise<void>((resolve) => {
        const request = store.put(log);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve(); // Silent fail to avoid loop logging
      });
    } catch (_) {
      // Ignored
    }
  }

  /**
   * Batch processes buffered telemetry logs and flushes them to database.
   */
  public async saveTelemetryLogsBatch(logs: Array<TelemetryEvent | AppError>): Promise<void> {
    if (logs.length === 0) return;
    try {
      const db = await this.initDB();
      const transaction = db.transaction(STORE_LOGS, "readwrite");
      const store = transaction.objectStore(STORE_LOGS);

      return new Promise<void>((resolve) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve(); // Ignore failures silently

        for (const item of logs) {
          const telemetryLog: TelemetryLog = {
            id: item.id,
            timestamp: item.timestamp,
            level: (item as any).category === "ERROR" ? "ERROR" : "INFO",
            module: (item as any).category || "TELEMETRY",
            message: (item as any).message || (item as any).name || "Telemetry Event",
            details: JSON.stringify((item as any).data || (item as any).context || {})
          };
          store.put(telemetryLog);
        }
      });
    } catch (_) {
      // Ignore database logging exceptions
    }
  }

  /**
   * Retrieves all logged telemetry items.
   */
  public async getLogs(): Promise<TelemetryLog[]> {
    try {
      const store = await this.getStore(STORE_LOGS, "readonly");
      return new Promise<TelemetryLog[]>((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = (e) => reject((e.target as any).error);
      });
    } catch (_) {
      return [];
    }
  }

  /**
   * Clears all tables in IndexedDB and invalidates caches.
   */
  public async clearAllData(): Promise<void> {
    this.questionsCache.clear();
    this.queriesCache.clear();

    const db = await this.initDB();
    const transaction = db.transaction(
      [STORE_QUESTIONS, STORE_LOGS, STORE_SESSIONS, STORE_SNAPSHOTS, STORE_CHANGELOG],
      "readwrite"
    );

    return new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => {
        logger.info("STORAGE_SERVICE", "Cleared all IndexedDB data stores successfully");
        resolve();
      };
      transaction.onerror = (event) => {
        const error = (event.target as any).error;
        logger.error("STORAGE_SERVICE", "Failed to clear data stores", error?.message);
        reject(error);
      };

      transaction.objectStore(STORE_QUESTIONS).clear();
      transaction.objectStore(STORE_LOGS).clear();
      transaction.objectStore(STORE_SESSIONS).clear();
      transaction.objectStore(STORE_SNAPSHOTS).clear();
      transaction.objectStore(STORE_CHANGELOG).clear();
    });
  }

  /**
   * Migrates legacy local storage objects safely with backup configurations.
   */
  public async migrateLegacyData(): Promise<void> {
    if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
      logger.info("STORAGE_SERVICE", "Skipping migration: Chrome local storage API not detected");
      return;
    }

    return new Promise<void>((resolve) => {
      chrome.storage.local.get(["mct_questions"], async (result) => {
        const legacyQuestions: Question[] = result.mct_questions;

        if (!legacyQuestions || !Array.isArray(legacyQuestions) || legacyQuestions.length === 0) {
          logger.info("STORAGE_SERVICE", "No legacy questions found to migrate");
          resolve();
          return;
        }

        logger.info("STORAGE_SERVICE", `Migrating ${legacyQuestions.length} legacy questions...`);

        try {
          await new Promise<void>((res, rej) => {
            chrome.storage.local.set({ mct_questions_backup: legacyQuestions }, () => {
              if (chrome.runtime.lastError) {
                rej(new Error(chrome.runtime.lastError.message));
              } else {
                res();
              }
            });
          });

          await this.saveQuestionsBatch(legacyQuestions);

          await new Promise<void>((res) => {
            chrome.storage.local.remove(["mct_questions"], () => {
              res();
            });
          });

          logger.info("STORAGE_SERVICE", "Legacy data migration successfully finalized");
        } catch (err: any) {
          logger.error("STORAGE_SERVICE", "Legacy migration failed", err.message || err);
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
   * Counts total questions matching filters.
   */
  public async countQuestions(filters?: QuestionFilters): Promise<number> {
    const all = await this.getQuestions(filters);
    return all.length;
  }

  /**
   * Creates a backup snapshot of current questions and settings.
   */
  public async createBackupSnapshot(
    triggeredBy: BackupSnapshot["triggeredBy"],
    settings: Settings,
    label?: string
  ): Promise<BackupSnapshot> {
    const questions = await this.getQuestions();
    const snapshot: BackupSnapshot = {
      id: "snap_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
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
        logger.info("STORAGE_SERVICE", `Created backup snapshot: ${snapshot.id}`);
        resolve(snapshot);
      };
      request.onerror = (event) => {
        const error = (event.target as any).error;
        reject(error);
      };
    });
  }

  /**
   * Retrieves all backup snapshots.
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
   * Restores database state from a backup snapshot.
   */
  public async restoreFromSnapshot(snapshotId: string): Promise<BackupSnapshot> {
    this.questionsCache.clear();
    this.queriesCache.clear();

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
        logger.info("STORAGE_SERVICE", `Successfully restored from snapshot: ${snapshotId}`);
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
   * Saves wellbeing session details.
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
   * Retrieves active wellbeing sessions within a range.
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
   * Audits IndexedDB records and rates integrity out of 100.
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
   * Self-heals corrupted records and updates database state.
   */
  public async repairDatabase(): Promise<{ fixed: number }> {
    this.questionsCache.clear();
    this.queriesCache.clear();

    const db = await this.initDB();
    const store = await this.getStore(STORE_QUESTIONS, "readonly");
    const questions: Question[] = await new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = (event) => reject((event.target as any).error);
    });

    let fixedCount = 0;
    const idMap = new Map<string, Question>();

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

export const storage = new StorageService();
