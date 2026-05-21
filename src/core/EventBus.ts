/**
 * EventBus.ts — Decoupled Event-Driven Messaging Broker
 * Implements a type-safe event bus supporting pub/sub communications,
 * strict exception boundaries, and performance telemetry instrumentation.
 */

import { logger } from "../common/logger";
import { TelemetryService } from "./TelemetryService";

export type EventCallback<T = any> = (data: T) => void | Promise<void>;

export class EventBus {
  private static instance: EventBus;
  private listeners = new Map<string, Set<EventCallback>>();

  private constructor() {}

  public static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  /**
   * Subscribes to a specific event topic.
   */
  public subscribe<T = any>(event: string, callback: EventCallback<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    logger.debug("EVENT_BUS", `Subscribed to event: ${event}`);

    // Return an unsubscribe function
    return () => {
      const set = this.listeners.get(event);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.listeners.delete(event);
        }
      }
      logger.debug("EVENT_BUS", `Unsubscribed from event: ${event}`);
    };
  }

  /**
   * Publishes an event to all subscribed listeners.
   * Runs handlers inside error boundaries to prevent cascaded failures.
   */
  public async publish<T = any>(event: string, data: T): Promise<void> {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;

    logger.debug("EVENT_BUS", `Publishing event: ${event} to ${set.size} listeners`);

    const promises = Array.from(set).map(async (callback) => {
      try {
        await callback(data);
      } catch (err: any) {
        logger.error("EVENT_BUS", `Error handling event: ${event}`, err?.message);
        TelemetryService.recordEvent({
          type: "EVENT_BUS_FAILURE",
          status: "failure",
          latency: 0,
          details: { event, error: err?.message, stack: err?.stack }
        });
      }
    });

    await Promise.all(promises);
  }

  /**
   * Clears all subscriptions (primarily used for cleanup or testing).
   */
  public clear(): void {
    this.listeners.clear();
    logger.debug("EVENT_BUS", "Cleared all active event subscriptions");
  }
}

export const eventBus = EventBus.getInstance();
