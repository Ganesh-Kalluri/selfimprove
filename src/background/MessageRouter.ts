/**
 * MessageRouter.ts
 * Central message router with runtime schema validation guards.
 * Dispatches verified requests to domain services.
 */

import { storage } from "../services/StorageService";
import { questionService } from "../services/QuestionService";
import { analyticsService } from "../services/AnalyticsService";
import { intelligence } from "./intelligence";
import { injectContentScriptIntoTab } from "./scripting";
import { logger } from "../common/logger";
import { MessageAction, ChromeMessage } from "../common/messages";
import { settingsManager } from "./SettingsManager";
import { syncService } from "./SyncService";
import { performanceMonitor } from "./PerformanceMonitor";
import { featureFlagManager } from "./FeatureFlag";
import {
  DifficultyRating,
  ErrorTag,
  QuestionFilters,
  QuestionStatus,
  ScreenSession,
  BackupSnapshot,
} from "../common/types";

const VALID_STATUSES = new Set<QuestionStatus>(["Correct", "Incorrect", "Unattempted"]);
const VALID_ERROR_TAGS = new Set<Exclude<ErrorTag, null>>(["C", "S", "A", "G"]);
const VALID_DIFFICULTIES = new Set<DifficultyRating>(["Easy", "Medium", "Hard"]);

export class MessageRouter {
  private lastSaveTime = 0;

  /**
   * Main incoming message handler. Runs validations, records latency, and catches errors.
   */
  public handleMessage(
    message: ChromeMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: any) => void
  ): boolean {
    const startTime = performance.now();
    const action = message.action;

    (async () => {
      try {
        logger.info("MESSAGE_ROUTER", `Received message action: ${action}`);
        
        if (!action || typeof action !== "string") {
          sendResponse({ success: false, error: "Invalid action type" });
          return;
        }

        switch (action) {
          case MessageAction.SAVE_QUESTION: {
            const now = Date.now();
            if (now - this.lastSaveTime < 500) {
              sendResponse({ success: false, error: "Rate limit: please wait before saving again" });
              return;
            }
            this.lastSaveTime = now;

            const rawPayload = message.payload;
            if (!this.isRecord(rawPayload) || !rawPayload.questionText) {
              sendResponse({ success: false, error: "Invalid payload: questionText is required" });
              return;
            }

            const source = typeof rawPayload.source === "string" ? rawPayload.source : "daemon";
            const question = await questionService.saveQuestion(rawPayload, source);

            analyticsService.invalidateCache();
            sendResponse({ success: true, question });
            break;
          }

          case MessageAction.UPDATE_QUESTION: {
            const rawPayload = message.payload;
            if (!this.isRecord(rawPayload) || typeof rawPayload.id !== "string" || !rawPayload.id) {
              sendResponse({ success: false, error: "Missing or invalid question ID for update" });
              return;
            }

            const question = await questionService.updateQuestion(rawPayload.id, rawPayload);
            analyticsService.invalidateCache();
            sendResponse({ success: true, question });
            break;
          }

          case MessageAction.DELETE_QUESTION: {
            const rawPayload = message.payload;
            if (!this.isRecord(rawPayload) || typeof rawPayload.id !== "string" || !rawPayload.id) {
              sendResponse({ success: false, error: "Missing or invalid ID for deletion" });
              return;
            }

            await questionService.deleteQuestion(rawPayload.id);
            analyticsService.invalidateCache();
            sendResponse({ success: true });
            break;
          }

          case MessageAction.GET_QUESTIONS: {
            const filters = this.normalizeFilters(message.payload);
            const questions = await questionService.getQuestions(filters);
            sendResponse({ success: true, questions });
            break;
          }

          case MessageAction.GET_ANALYTICS: {
            const dateStr = this.isRecord(message.payload)
              ? this.normalizeDateKey(message.payload.dateStr) || undefined
              : undefined;
            const questions = await storage.getQuestions();
            const payload = analyticsService.computeAnalytics(questions, dateStr);
            sendResponse({ success: true, data: payload });
            break;
          }

          case MessageAction.GET_INTELLIGENCE: {
            const questions = await storage.getQuestions();
            const advice = intelligence.generateMetaCognitiveAdvice(questions);
            sendResponse({ success: true, data: advice });
            break;
          }

          case MessageAction.GET_SETTINGS: {
            const settings = await settingsManager.getSettings();
            sendResponse({ success: true, settings });
            break;
          }

          case MessageAction.SAVE_SETTINGS: {
            const savedSettings = await settingsManager.saveSettings(message.payload);
            sendResponse({ success: true, settings: savedSettings });
            break;
          }

          case MessageAction.CLEAR_ALL_DATA: {
            await storage.clearAllData();
            analyticsService.invalidateCache();
            sendResponse({ success: true });
            break;
          }

          case MessageAction.DUMP_LOGS: {
            const logs = logger.getLogs();
            const persistentLogs = await storage.getLogs();
            sendResponse({ success: true, inMemory: logs, persistent: persistentLogs });
            break;
          }

          case MessageAction.CREATE_BACKUP: {
            const triggeredBy =
              this.isRecord(message.payload) && typeof message.payload.triggeredBy === "string"
                ? (message.payload.triggeredBy as BackupSnapshot["triggeredBy"])
                : "manual";
            const label =
              this.isRecord(message.payload) && typeof message.payload.label === "string"
                ? message.payload.label
                : undefined;
            
            const settings = await settingsManager.getSettings();
            try {
              const snapshot = await syncService.createBackupSnapshot(triggeredBy, settings, label);
              sendResponse({ success: true, snapshotId: snapshot.id });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.GET_SNAPSHOTS: {
            try {
              const snapshots = await storage.getSnapshots();
              sendResponse({ success: true, snapshots });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.RESTORE_SNAPSHOT: {
            const id =
              this.isRecord(message.payload) && typeof message.payload.id === "string"
                ? message.payload.id
                : "";
            if (!id) {
              sendResponse({ success: false, error: "Missing or invalid snapshot ID" });
              return;
            }
            
            const settings = await settingsManager.getSettings();
            try {
              await syncService.restoreFromSnapshot(id, settings);
              analyticsService.invalidateCache();
              sendResponse({ success: true });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.GET_QUESTIONS_PAGINATED: {
            const page =
              this.isRecord(message.payload) && typeof message.payload.page === "number"
                ? message.payload.page
                : 0;
            const pageSize =
              this.isRecord(message.payload) && typeof message.payload.pageSize === "number"
                ? message.payload.pageSize
                : 25;
            const filters = this.normalizeFilters(message.payload);
            try {
              const result = await storage.getQuestionsPaginated(page, pageSize, filters);
              sendResponse({ success: true, result });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.SAVE_SESSION: {
            const rawPayload = this.isRecord(message.payload) ? message.payload : null;
            if (!rawPayload || typeof rawPayload.id !== "string") {
              sendResponse({ success: false, error: "Invalid session payload: id is required" });
              return;
            }
            const session: ScreenSession = {
              id: rawPayload.id,
              startTime: this.readString(rawPayload.startTime),
              endTime: typeof rawPayload.endTime === "string" ? rawPayload.endTime : null,
              activeSeconds:
                typeof rawPayload.activeSeconds === "number" ? rawPayload.activeSeconds : 0,
              date: this.readString(rawPayload.date),
            };
            try {
              await storage.saveSession(session);
              sendResponse({ success: true });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.GET_SESSIONS: {
            const dateFrom =
              this.isRecord(message.payload) && typeof message.payload.dateFrom === "string"
                ? message.payload.dateFrom
                : undefined;
            const dateTo =
              this.isRecord(message.payload) && typeof message.payload.dateTo === "string"
                ? message.payload.dateTo
                : undefined;
            try {
              const sessions = await storage.getSessions(dateFrom, dateTo);
              sendResponse({ success: true, sessions });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.GET_HEALTH_REPORT: {
            try {
              const report = await storage.getHealthReport();
              sendResponse({ success: true, report });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.REPAIR_DATABASE: {
            try {
              const result = await syncService.repairDatabase();
              analyticsService.invalidateCache();
              sendResponse({ success: true, result });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.VALIDATE_MEDIA: {
            try {
              const report = await syncService.validateMedia();
              sendResponse({ success: true, report });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message });
            }
            break;
          }

          case MessageAction.INJECT_CONTENT_SCRIPT: {
            const tabId = message.payload && this.isRecord(message.payload) ? message.payload.tabId : null;
            if (typeof tabId !== "number") {
              sendResponse({ success: false, error: "Missing or invalid tabId for content script injection" });
              return;
            }
            try {
              await injectContentScriptIntoTab(tabId);
              sendResponse({ success: true });
            } catch (err: any) {
              sendResponse({ success: false, error: err.message || "Failed script injection" });
            }
            break;
          }

          default:
            sendResponse({ success: false, error: `Unknown background action: ${action}` });
        }
      } catch (err: any) {
        logger.error(
          "MESSAGE_ROUTER",
          `Error processing action: ${action}`,
          err.message || err
        );
        sendResponse({ success: false, error: err.message || "Internal Service Worker Error" });
      } finally {
        const duration = performance.now() - startTime;
        performanceMonitor.recordMessageLatency(action, duration);
      }
    })();

    return true; // Keep message channel open for async response
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private readString(value: unknown, fallback = "", maxLength = 20000): string {
    return typeof value === "string" ? value.slice(0, maxLength) : fallback;
  }

  private normalizeErrorTag(value: unknown): ErrorTag {
    return typeof value === "string" && VALID_ERROR_TAGS.has(value as Exclude<ErrorTag, null>)
      ? (value as Exclude<ErrorTag, null>)
      : null;
  }

  private normalizeDateKey(value: unknown): string | null {
    const text = this.readString(value, "", 20).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
  }

  private normalizeFilters(payload: unknown): QuestionFilters | undefined {
    if (!this.isRecord(payload)) return undefined;
    const rawFilters = payload.filters;
    if (!this.isRecord(rawFilters)) return undefined;

    const filters: QuestionFilters = {};
    if (Array.isArray(rawFilters.status)) {
      const statuses = rawFilters.status.filter(
        (status): status is QuestionStatus =>
          typeof status === "string" && VALID_STATUSES.has(status as QuestionStatus)
      );
      if (statuses.length > 0) filters.status = statuses;
    }

    const section = this.readString(rawFilters.section, "", 120).trim();
    if (section) filters.section = section;

    if ("errorTag" in rawFilters) {
      filters.errorTag = this.normalizeErrorTag(rawFilters.errorTag);
    }

    const date = this.normalizeDateKey(rawFilters.date);
    const dateFrom = this.normalizeDateKey(rawFilters.dateFrom);
    const dateTo = this.normalizeDateKey(rawFilters.dateTo);
    if (date) filters.date = date;
    if (dateFrom) filters.dateFrom = dateFrom;
    if (dateTo) filters.dateTo = dateTo;

    const search = this.readString(rawFilters.search, "", 500).trim();
    if (search) filters.search = search;

    return filters;
  }
}

export const messageRouter = new MessageRouter();
