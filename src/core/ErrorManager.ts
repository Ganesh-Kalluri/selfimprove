/**
 * ErrorManager.ts — Centralized System-Wide Error Management
 * Categorizes system errors, executes recovery strategies, and forwards to TelemetryService.
 */

import { logger } from "../common/logger";

export enum ErrorCategory {
  PARSER_ERROR = "PARSER_ERROR",
  STORAGE_ERROR = "STORAGE_ERROR",
  SCRAPER_ERROR = "SCRAPER_ERROR",
  NETWORK_ERROR = "NETWORK_ERROR",
  SECURITY_ERROR = "SECURITY_ERROR",
  SYSTEM_ERROR = "SYSTEM_ERROR"
}

export interface AppError {
  id: string;
  timestamp: string;
  category: ErrorCategory;
  message: string;
  stack?: string;
  context?: Record<string, any>;
  recovered: boolean;
}

export class DatabaseException extends Error {
  constructor(message: string, public context?: Record<string, any>) {
    super(message);
    this.name = "DatabaseException";
  }
}

export class ParserException extends Error {
  constructor(message: string, public context?: Record<string, any>) {
    super(message);
    this.name = "ParserException";
  }
}

export class ScraperException extends Error {
  constructor(message: string, public context?: Record<string, any>) {
    super(message);
    this.name = "ScraperException";
  }
}

export class SecurityException extends Error {
  constructor(message: string, public context?: Record<string, any>) {
    super(message);
    this.name = "SecurityException";
  }
}

export class NetworkException extends Error {
  constructor(message: string, public context?: Record<string, any>) {
    super(message);
    this.name = "NetworkException";
  }
}


export class ErrorManager {
  private static telemetryCallback: ((error: AppError) => void) | null = null;

  /**
   * Registers a callback to forward processed errors to the TelemetryService.
   */
  public static registerTelemetryCallback(callback: (error: AppError) => void): void {
    this.telemetryCallback = callback;
  }

  /**
   * Main entry point for error tracking and recovery.
   * Logs, categorizes, executes recovery strategies, and triggers telemetry syncing.
   */
  public static async handleError(
    error: Error | any,
    category: ErrorCategory,
    context?: Record<string, any>,
    recoveryStrategy?: () => Promise<boolean>
  ): Promise<boolean> {
    const timestamp = new Date().toISOString();
    const id = "err_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9);
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : new Error().stack;

    logger.error("ERROR_MANAGER", `[${category}] ${message}`, { id, context });

    let recovered = false;
    if (recoveryStrategy) {
      try {
        logger.info("ERROR_MANAGER", `Attempting recovery for error: ${id}`);
        recovered = await recoveryStrategy();
        if (recovered) {
          logger.info("ERROR_MANAGER", `Successfully recovered from error: ${id}`);
        } else {
          logger.warn("ERROR_MANAGER", `Recovery strategy returned false for error: ${id}`);
        }
      } catch (recoveryErr: any) {
        logger.error(
          "ERROR_MANAGER",
          `Recovery strategy crashed for error: ${id}`,
          recoveryErr?.message
        );
      }
    }

    const appError: AppError = {
      id,
      timestamp,
      category,
      message,
      stack,
      context,
      recovered
    };

    if (this.telemetryCallback) {
      try {
        this.telemetryCallback(appError);
      } catch (telErr) {
        console.error("Failed to forward error to telemetry", telErr);
      }
    }

    return recovered;
  }
}
