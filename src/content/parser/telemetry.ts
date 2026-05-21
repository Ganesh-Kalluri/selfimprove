/**
 * telemetry.ts — Telemetry and Diagnostics Module
 * Collects and reports metrics about parsing and rendering performance.
 */

export interface TelemetryRecord {
  timestamp: number;
  input: string;
  normalized?: string;
  latex: string;
  parserUsed: "local" | "mathjs" | "peg" | "recovery";
  latencyMs: number;
  success: boolean;
  error?: string;
}

class TelemetryTracker {
  private history: TelemetryRecord[] = [];
  private maxHistorySize: number = 200;
  private cacheHits: number = 0;
  private cacheMisses: number = 0;

  public record(input: string, record: Omit<TelemetryRecord, "timestamp">): void {
    const fullRecord: TelemetryRecord = {
      ...record,
      timestamp: Date.now()
    };
    this.history.unshift(fullRecord);
    if (this.history.length > this.maxHistorySize) {
      this.history.pop();
    }
  }

  public recordCacheHit(): void {
    this.cacheHits++;
  }

  public recordCacheMiss(): void {
    this.cacheMisses++;
  }

  public getHistory(): TelemetryRecord[] {
    return [...this.history];
  }

  public getStats() {
    const total = this.history.length;
    if (total === 0) {
      return {
        totalParsed: 0,
        averageLatencyMs: 0,
        successRate: 100,
        cacheHitRate: 0,
        parserDistribution: { local: 0, mathjs: 0, peg: 0, recovery: 0 }
      };
    }

    const successCount = this.history.filter(r => r.success).length;
    const totalLatency = this.history.reduce((sum, r) => sum + r.latencyMs, 0);
    const cacheTotal = this.cacheHits + this.cacheMisses;

    const distribution = { local: 0, mathjs: 0, peg: 0, recovery: 0 };
    this.history.forEach(r => {
      distribution[r.parserUsed]++;
    });

    return {
      totalParsed: total,
      averageLatencyMs: totalLatency / total,
      successRate: (successCount / total) * 100,
      cacheHitRate: cacheTotal > 0 ? (this.cacheHits / cacheTotal) * 100 : 0,
      parserDistribution: distribution
    };
  }

  public clear(): void {
    this.history = [];
    this.cacheHits = 0;
    this.cacheMisses = 0;
  }
}

export const telemetryTracker = new TelemetryTracker();

export function recordTelemetry(input: string, result: {
  latex: string;
  parserUsed: "local" | "mathjs" | "peg" | "recovery";
  latencyMs: number;
  success: boolean;
  error?: string;
}): void {
  telemetryTracker.record(input, result);
}
