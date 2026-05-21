/**
 * AnalyticsService.ts — Enterprise Performance & Analytics Service
 * Computes daily accuracies, section breakdowns, error tag distribution metrics,
 * and 7-day trend records. Features robust cached calculation invalidation.
 */

import {
  Question,
  AnalyticsPayload,
  DailyAnalytics,
  SectionBreakdown,
  TagFrequency
} from "../common/types";
import { logger } from "../common/logger";
import { Profiler } from "../common/utils";
import { addLocalDays, dateKeyFromIso, toLocalDateKey } from "../common/dates";

export class AnalyticsService {
  private cache: {
    key: string;
    payload: AnalyticsPayload;
  } | null = null;

  /**
   * Helper to format Date object into local YYYY-MM-DD string.
   */
  public toDateKey(date: Date): string {
    return toLocalDateKey(date);
  }

  /**
   * Generates a unique cache key to represent the current state of questions data.
   */
  private generateCacheKey(questions: Question[], dateStr: string): string {
    if (questions.length === 0) return `0_${dateStr}`;
    let maxTime = 0;
    for (const q of questions) {
      const t = new Date(q.savedAt).getTime();
      if (t > maxTime) maxTime = t;
    }
    return `${questions.length}_${maxTime}_${dateStr}`;
  }

  /**
   * Compiles performance details for a specific date key.
   */
  public calculateDailyAccuracy(questions: Question[], dateStr: string): DailyAnalytics {
    const dayQs = questions.filter((q) => {
      const qDate = q.date || dateKeyFromIso(q.savedAt);
      return qDate === dateStr;
    });

    const attempted = dayQs.filter((q) => q.status !== "Unattempted");
    const correct = dayQs.filter((q) => q.status === "Correct");
    const incorrect = attempted.filter((q) => q.status === "Incorrect");
    const unattempted = dayQs.length - attempted.length;

    return {
      date: dateStr,
      total: dayQs.length,
      attempted: attempted.length,
      correct: correct.length,
      incorrect: incorrect.length,
      unattempted,
      accuracyPercent:
        attempted.length > 0 ? Math.round((correct.length / attempted.length) * 100) : 0
    };
  }

  /**
   * Calculates performance distribution across exam subject sections.
   */
  public calculateSectionBreakdown(questions: Question[]): SectionBreakdown {
    const breakdown: SectionBreakdown = {};

    for (const q of questions) {
      const sec = q.section || "Quantitative Aptitude";
      if (!breakdown[sec]) {
        breakdown[sec] = { correct: 0, incorrect: 0, unattempted: 0, total: 0 };
      }

      breakdown[sec].total++;
      if (q.status === "Correct") {
        breakdown[sec].correct++;
      } else if (q.status === "Incorrect") {
        breakdown[sec].incorrect++;
      } else {
        breakdown[sec].unattempted++;
      }
    }

    return breakdown;
  }

  /**
   * Accumulates the frequency of tagged errors.
   */
  public calculateTagFrequency(questions: Question[]): TagFrequency {
    const freq: TagFrequency = { C: 0, S: 0, A: 0, G: 0, None: 0 };

    for (const q of questions) {
      const tag = q.errorTag;
      if (tag && tag in freq) {
        freq[tag]++;
      } else {
        freq.None++;
      }
    }

    return freq;
  }

  /**
   * Compiles the full analytical payload with 7-day trend metrics.
   */
  public computeAnalytics(questions: Question[], todayStr?: string): AnalyticsPayload {
    const activeTodayStr = todayStr || this.toDateKey(new Date());
    const cacheKey = this.generateCacheKey(questions, activeTodayStr);

    if (this.cache && this.cache.key === cacheKey) {
      logger.debug("ANALYTICS_SERVICE", "Analytics cache hit");
      return this.cache.payload;
    }

    return Profiler.profileSync(
      "computeAnalytics",
      () => {
        logger.info("ANALYTICS_SERVICE", `Computing analytics for ${questions.length} questions`);

        const daily = this.calculateDailyAccuracy(questions, activeTodayStr);
        const sectionBreakdown = this.calculateSectionBreakdown(questions);
        const tagFrequency = this.calculateTagFrequency(questions);

        const trend: DailyAnalytics[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = addLocalDays(new Date(), -i);
          const dayStr = this.toDateKey(d);
          trend.push(this.calculateDailyAccuracy(questions, dayStr));
        }

        const payload: AnalyticsPayload = {
          daily,
          sectionBreakdown,
          tagFrequency,
          trend
        };

        this.cache = {
          key: cacheKey,
          payload
        };

        return payload;
      },
      "ANALYTICS_SERVICE"
    );
  }

  /**
   * Clears the current cache structure.
   */
  public invalidateCache(): void {
    this.cache = null;
    logger.debug("ANALYTICS_SERVICE", "Analytics cache invalidated");
  }
}

export const analyticsService = new AnalyticsService();
