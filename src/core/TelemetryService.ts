/**
 * TelemetryService.ts — Universal Metacognitive Diagnostic & Logging Service
 * Registers system events, metrics, and error traces, storing them in IndexedDB.
 */

import { AppError, ErrorCategory, ErrorManager } from "./ErrorManager";
import { logger } from "../common/logger";

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  name: string;
  category: "METRICS" | "UI" | "SCRAPER" | "SYSTEM" | "ERROR";
  data?: Record<string, any>;
}

export class TelemetryService {
  private static logBuffer: Array<TelemetryEvent | AppError> = [];
  private static MAX_BUFFER_SIZE = 50;
  private static storageDelegate: ((logs: Array<TelemetryEvent | AppError>) => Promise<void>) | null = null;

  /**
   * Registers a delegation function to write cached logs to database storage.
   */
  public static registerStorageDelegate(
    delegate: (logs: Array<TelemetryEvent | AppError>) => Promise<void>
  ): void {
    this.storageDelegate = delegate;
    // Bind Telemetry into central ErrorManager to automatically report errors
    ErrorManager.registerTelemetryCallback((err) => {
      this.reportError(err);
    });
  }

  /**
   * Logs a standard system/metric/UI event.
   */
  public static logEvent(
    name: string,
    category: TelemetryEvent["category"],
    data?: Record<string, any>
  ): void {
    const event: TelemetryEvent = {
      id: "tel_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString(),
      name,
      category,
      data
    };

    logger.info("TELEMETRY", `Event: ${name} [${category}]`, data);
    this.pushLog(event);
  }

  /**
   * Specifically logs diagnostic performance metrics.
   */
  public static logMetric(metricName: string, durationMs: number, context?: Record<string, any>): void {
    this.logEvent(metricName, "METRICS", { durationMs, ...context });
  }

  /**
   * Forwards custom AppErrors to Telemetry.
   */
  private static reportError(error: AppError): void {
    this.pushLog(error);
  }

  /**
   * Manages buffer accumulation and flush.
   */
  private static pushLog(item: TelemetryEvent | AppError): void {
    this.logBuffer.push(item);
    if (this.logBuffer.length >= this.MAX_BUFFER_SIZE || item.category === "ERROR") {
      this.flushLogs();
    }
  }

  /**
   * Flushes telemetry buffer to DB.
   */
  public static async flushLogs(): Promise<void> {
    if (this.logBuffer.length === 0) return;
    const batch = [...this.logBuffer];
    this.logBuffer = [];

    if (this.storageDelegate) {
      try {
        await this.storageDelegate(batch);
      } catch (err) {
        console.error("Telemetry failed to flush logs to persistent storage", err);
        // Put logs back in buffer to avoid data loss
        this.logBuffer = [...batch, ...this.logBuffer].slice(0, 100);
      }
    }
  }
}
