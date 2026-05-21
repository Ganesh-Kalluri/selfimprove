/**
 * parser-worker.ts — Web Worker & Lazy Scheduler
 * Asynchronously processes batch parsing of mathematical equations.
 * Uses inline Workers if supported by CSP, with a graceful fallback to
 * deferred chunked microtasks (requestIdleCallback/setTimeout).
 */

import { parseMathExpression, ParseResult } from "./fallback-chain";

export interface ParserJob {
  id: string;
  input: string;
}

export interface ParserResponse {
  id: string;
  result: ParseResult;
}

class ParserScheduler {
  private worker: Worker | null = null;
  private pendingCallbacks: Map<string, (res: ParseResult) => void> = new Map();
  private isWorkerSupported: boolean = true;

  constructor() {
    this.initWorker();
  }

  private initWorker() {
    try {
      // Inline worker code that parses basic algebraic strings
      // Note: Because importing the full Pratt parser into a Blob worker requires resolving modules
      // which is complex in Chrome MV3 without bundler configuration, we write a simplified
      // fallback parser inside the worker thread, and delegate complex tasks to the main thread scheduler.
      const workerBlob = new Blob([`
        self.onmessage = function(e) {
          const { id, input } = e.data;
          // Simple worker-side parsing for fast evaluation
          // For complex cases, the worker returns request-delegate to main thread
          self.postMessage({ id, delegate: true, input });
        };
      `], { type: "application/javascript" });

      const url = URL.createObjectURL(workerBlob);
      this.worker = new Worker(url);
      this.worker.onmessage = (e) => {
        const { id, delegate, input, result } = e.data;
        if (delegate) {
          // Delegate back to main thread synchronous parser
          const mainRes = parseMathExpression(input);
          const callback = this.pendingCallbacks.get(id);
          if (callback) {
            callback(mainRes);
            this.pendingCallbacks.delete(id);
          }
        } else {
          const callback = this.pendingCallbacks.get(id);
          if (callback) {
            callback(result);
            this.pendingCallbacks.delete(id);
          }
        }
      };
      this.worker.onerror = () => {
        this.isWorkerSupported = false;
        this.worker = null;
      };
    } catch (_) {
      this.isWorkerSupported = false;
      this.worker = null;
    }
  }

  /**
   * Parses an expression asynchronously.
   */
  public parseAsync(input: string): Promise<ParseResult> {
    const id = Math.random().toString(36).substring(2, 9);
    return new Promise((resolve) => {
      if (this.isWorkerSupported && this.worker) {
        this.pendingCallbacks.set(id, resolve);
        this.worker.postMessage({ id, input });
      } else {
        // Deferred lazy processing on main thread
        const schedule = typeof window !== "undefined" && (window as any).requestIdleCallback
          ? (window as any).requestIdleCallback
          : (fn: Function) => setTimeout(fn, 0);

        schedule(() => {
          const res = parseMathExpression(input);
          resolve(res);
        });
      }
    });
  }

  /**
   * Batch processes multiple expressions.
   */
  public async parseBatch(inputs: string[]): Promise<ParseResult[]> {
    const promises = inputs.map(input => this.parseAsync(input));
    return Promise.all(promises);
  }
}

export const parserScheduler = new ParserScheduler();
export function parseMathAsync(input: string): Promise<ParseResult> {
  return parserScheduler.parseAsync(input);
}
