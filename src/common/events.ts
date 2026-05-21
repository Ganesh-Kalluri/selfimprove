/**
 * events.ts — Typed Database Event Bus
 * Lightweight pub/sub for propagating DB state changes across the dashboard UI.
 */

export type DBEventType =
  | "QUESTION_SAVED"
  | "QUESTION_UPDATED"
  | "QUESTION_DELETED"
  | "DATA_CLEARED"
  | "BACKUP_CREATED"
  | "IMPORT_COMPLETE"
  | "IMPORT_PROGRESS"
  | "HEALTH_CHECKED"
  | "SESSION_TICK"
  | "REMINDER_FIRED";

export interface DBEventPayload {
  QUESTION_SAVED: { id: string };
  QUESTION_UPDATED: { id: string };
  QUESTION_DELETED: { id: string };
  DATA_CLEARED: Record<string, never>;
  BACKUP_CREATED: { snapshotId: string; questionCount: number };
  IMPORT_COMPLETE: { imported: number; skipped: number; errors: number };
  IMPORT_PROGRESS: { percent: number; message: string };
  HEALTH_CHECKED: { score: number };
  SESSION_TICK: { activeSeconds: number };
  REMINDER_FIRED: { type: string; message: string; icon: string };
}

type Listener<T extends DBEventType> = (payload: DBEventPayload[T]) => void;

class DBEventBus {
  private listeners: Partial<{ [K in DBEventType]: Listener<K>[] }> = {};

  /** Subscribe to an event */
  public on<T extends DBEventType>(event: T, listener: Listener<T>): () => void {
    if (!this.listeners[event]) {
      (this.listeners[event] as Listener<T>[]) = [];
    }
    (this.listeners[event] as Listener<T>[]).push(listener);
    // Return unsubscribe function
    return () => this.off(event, listener);
  }

  /** Unsubscribe from an event */
  public off<T extends DBEventType>(event: T, listener: Listener<T>): void {
    const arr = this.listeners[event] as Listener<T>[] | undefined;
    if (!arr) return;
    const idx = arr.indexOf(listener);
    if (idx !== -1) arr.splice(idx, 1);
  }

  /** Emit an event with payload */
  public emit<T extends DBEventType>(event: T, payload: DBEventPayload[T]): void {
    const arr = this.listeners[event] as Listener<T>[] | undefined;
    if (!arr) return;
    for (const listener of arr) {
      try {
        listener(payload);
      } catch (err) {
        console.error(`[DBEventBus] Error in listener for "${event}":`, err);
      }
    }
  }

  /** Remove all listeners (cleanup) */
  public clear(): void {
    this.listeners = {};
  }
}

export const eventBus = new DBEventBus();
