/**
 * PerformanceMonitor.ts
 * Telemetry and performance monitoring module for MCTracker.
 * Tracks service worker wakeups, message latency, db operations, and memory impact.
 */

import { logger } from "../common/logger";

export interface LatencyMetric {
  action: string;
  durationMs: number;
  timestamp: number;
}

export interface PerformanceMetrics {
  wakeups: number;
  totalMessagesProcessed: number;
  averageLatencyMs: number;
  latencies: LatencyMetric[];
  dbTransactionsCount: number;
  memoryUsage: {
    jsHeapSizeLimit?: number;
    totalJSHeapSize?: number;
    usedJSHeapSize?: number;
  } | null;
  extractionTimings: {
    totalExtractions: number;
    averageExtractionMs: number;
  };
}

export class PerformanceMonitor {
  private wakeups = 0;
  private totalMessagesProcessed = 0;
  private dbTransactionsCount = 0;
  private totalLatencyMs = 0;
  private latencies: LatencyMetric[] = [];
  private totalExtractions = 0;
  private totalExtractionMs = 0;

  constructor() {
    this.incrementWakeupCount();
  }

  private incrementWakeupCount(): void {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_perf_wakeups"], (result) => {
        const count = (result.mct_perf_wakeups || 0) + 1;
        this.wakeups = count;
        chrome.storage.local.set({ mct_perf_wakeups: count });
        logger.info("PERF_MONITOR", `Service worker wakeup count: ${count}`);
      });
    } else {
      this.wakeups++;
    }
  }

  public recordMessageLatency(action: string, durationMs: number): void {
    this.totalMessagesProcessed++;
    this.totalLatencyMs += durationMs;
    
    const metric: LatencyMetric = {
      action,
      durationMs,
      timestamp: Date.now(),
    };
    
    this.latencies.push(metric);
    if (this.latencies.length > 50) {
      this.latencies.shift(); // Keep last 50 metrics
    }
    
    logger.info("PERF_MONITOR", `Action ${action} processed in ${durationMs.toFixed(1)}ms`);
  }

  public recordDbTransaction(): void {
    this.dbTransactionsCount++;
  }

  public recordExtraction(durationMs: number): void {
    this.totalExtractions++;
    this.totalExtractionMs += durationMs;
    logger.info("PERF_MONITOR", `Extraction performed in ${durationMs.toFixed(1)}ms`);
  }

  public getMetrics(): PerformanceMetrics {
    const memory = (typeof performance !== "undefined" && (performance as any).memory) 
      ? {
          jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit,
          totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
          usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
        }
      : null;

    return {
      wakeups: this.wakeups,
      totalMessagesProcessed: this.totalMessagesProcessed,
      averageLatencyMs: this.totalMessagesProcessed > 0 ? this.totalLatencyMs / this.totalMessagesProcessed : 0,
      latencies: [...this.latencies],
      dbTransactionsCount: this.dbTransactionsCount,
      memoryUsage: memory,
      extractionTimings: {
        totalExtractions: this.totalExtractions,
        averageExtractionMs: this.totalExtractions > 0 ? this.totalExtractionMs / this.totalExtractions : 0,
      }
    };
  }

  public async clearMetrics(): Promise<void> {
    this.totalMessagesProcessed = 0;
    this.totalLatencyMs = 0;
    this.latencies = [];
    this.dbTransactionsCount = 0;
    this.totalExtractions = 0;
    this.totalExtractionMs = 0;
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      this.wakeups = 1;
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ mct_perf_wakeups: 1 }, () => resolve());
      });
    }
  }
}

export const performanceMonitor = new PerformanceMonitor();
