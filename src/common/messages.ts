/**
 * messages.ts — Centralized Chrome Extension Message Schema and Diagnostics Engine
 */

export enum MessageAction {
  // Background/Service Worker routes
  SAVE_QUESTION = "SAVE_QUESTION",
  UPDATE_QUESTION = "UPDATE_QUESTION",
  DELETE_QUESTION = "DELETE_QUESTION",
  GET_QUESTIONS = "GET_QUESTIONS",
  GET_ANALYTICS = "GET_ANALYTICS",
  GET_INTELLIGENCE = "GET_INTELLIGENCE",
  GET_SETTINGS = "GET_SETTINGS",
  SAVE_SETTINGS = "SAVE_SETTINGS",
  CLEAR_ALL_DATA = "CLEAR_ALL_DATA",
  DUMP_LOGS = "DUMP_LOGS",
  CREATE_BACKUP = "CREATE_BACKUP",
  GET_SNAPSHOTS = "GET_SNAPSHOTS",
  RESTORE_SNAPSHOT = "RESTORE_SNAPSHOT",
  GET_QUESTIONS_PAGINATED = "GET_QUESTIONS_PAGINATED",
  SAVE_SESSION = "SAVE_SESSION",
  GET_SESSIONS = "GET_SESSIONS",
  GET_HEALTH_REPORT = "GET_HEALTH_REPORT",
  REPAIR_DATABASE = "REPAIR_DATABASE",
  VALIDATE_MEDIA = "VALIDATE_MEDIA",
  INJECT_CONTENT_SCRIPT = "INJECT_CONTENT_SCRIPT",

  // Content Script routes
  PING = "PING",
  SCRAPE_QUESTION = "SCRAPE_QUESTION",
  DUMP_DOM = "DUMP_DOM"
}

export interface ChromeMessage<T = unknown> {
  action: MessageAction | string;
  payload?: T;
}

export interface MessageTelemetry {
  sentCount: number;
  successCount: number;
  failureCount: number;
  durationsMs: number[];
}

/**
 * Diagnostics and Telemetry manager for Extension Message Channels.
 */
export class MessageDiagnostics {
  private static telemetry: Record<string, MessageTelemetry> = {};

  /**
   * Tracks a sent message.
   */
  public static trackSend(action: string): number {
    if (!this.telemetry[action]) {
      this.telemetry[action] = { sentCount: 0, successCount: 0, failureCount: 0, durationsMs: [] };
    }
    this.telemetry[action].sentCount++;
    return Date.now();
  }

  /**
   * Tracks a message response.
   */
  public static trackResponse(action: string, startTime: number, success: boolean): void {
    const elapsed = Date.now() - startTime;
    const stats = this.telemetry[action];
    if (stats) {
      if (success) {
        stats.successCount++;
      } else {
        stats.failureCount++;
      }
      stats.durationsMs.push(elapsed);
      // Keep only last 100 durations to prevent leaks
      if (stats.durationsMs.length > 100) {
        stats.durationsMs.shift();
      }
    }
  }

  /**
   * Retrieves diagnostics telemetry snapshot.
   */
  public static getReport(): Record<string, any> {
    const report: Record<string, any> = {};
    for (const [action, stats] of Object.entries(this.telemetry)) {
      const avgDuration = stats.durationsMs.length > 0 
        ? Math.round(stats.durationsMs.reduce((a, b) => a + b, 0) / stats.durationsMs.length)
        : 0;
      report[action] = {
        sent: stats.sentCount,
        success: stats.successCount,
        failures: stats.failureCount,
        avgDurationMs: avgDuration
      };
    }
    return report;
  }
}
