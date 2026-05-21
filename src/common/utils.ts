/**
 * utils.ts — Centralized utilities for the Meta-Cognitive Tracker
 */

import { logger } from "./logger";

/**
 * Creates a debounced function that delays invoking func until after wait milliseconds
 * have elapsed since the last time the debounced function was invoked.
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  return function (this: any, ...args: Parameters<T>): void {
    const context = this;
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      func.apply(context, args);
    }, wait);
  };
}

/**
 * Creates a throttled function that only invokes func at most once per every
 * limit milliseconds.
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;

  return function (this: any, ...args: Parameters<T>): void {
    const context = this;
    if (!inThrottle) {
      func.apply(context, args);
      inThrottle = true;
      setTimeout(() => {
        inThrottle = false;
      }, limit);
    }
  };
}

/**
 * Batches callbacks to execute within the browser's requestAnimationFrame cycle.
 * Extremely useful for visual DOM rendering performance.
 */
export function batchDOMUpdates(callback: () => void): void {
  if (typeof requestAnimationFrame !== "undefined") {
    requestAnimationFrame(() => {
      try {
        callback();
      } catch (err: any) {
        logger.error("DOM_BATCH", "Failed executing DOM batch updates", err.message || err);
      }
    });
  } else {
    // Fallback if not in visual context
    try {
      callback();
    } catch (err: any) {
      logger.error(
        "DOM_BATCH_FALLBACK",
        "Failed executing fallback DOM updates",
        err.message || err
      );
    }
  }
}

/**
 * Performance Profiler utility for measuring and logging exact durations
 * of code blocks.
 */
export class Profiler {
  private static activeTimers: Map<string, number> = new Map();

  /**
   * Starts a performance timer for the given tag
   */
  public static start(tag: string): void {
    if (typeof performance !== "undefined") {
      this.activeTimers.set(tag, performance.now());
    } else {
      this.activeTimers.set(tag, Date.now());
    }
  }

  /**
   * Ends a performance timer, measures the duration, and logs it to the central logger
   */
  public static end(tag: string, module = "PERF_PROFILER"): number {
    const startTime = this.activeTimers.get(tag);
    if (startTime === undefined) {
      logger.warn(module, `Attempted to end timer '${tag}' without starting it.`);
      return 0;
    }

    const endTime = typeof performance !== "undefined" ? performance.now() : Date.now();
    const duration = endTime - startTime;
    this.activeTimers.delete(tag);

    logger.debug(module, `Timer '${tag}' finished in ${duration.toFixed(2)}ms`);
    return duration;
  }

  /**
   * Executes a synchronous function, profiles it, and returns the result.
   */
  public static profileSync<T>(tag: string, func: () => T, module = "PERF_PROFILER"): T {
    this.start(tag);
    try {
      return func();
    } finally {
      this.end(tag, module);
    }
  }

  /**
   * Executes an asynchronous function, profiles it, and returns the result.
   */
  public static async profileAsync<T>(
    tag: string,
    func: () => Promise<T>,
    module = "PERF_PROFILER"
  ): Promise<T> {
    this.start(tag);
    try {
      return await func();
    } finally {
      this.end(tag, module);
    }
  }
}
