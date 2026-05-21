import { TelemetryLog } from "./types";

class CentralLogger {
  private logs: TelemetryLog[] = [];
  private maxLogs = 500;
  private debugMode = false;

  constructor() {
    // Try to load initial debug status if in extension context
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_settings"], (result) => {
        if (result && result.mct_settings) {
          this.debugMode = !!result.mct_settings.debugMode;
        }
      });
      // Listen to changes to dynamic settings
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes.mct_settings) {
          const newVal = changes.mct_settings.newValue;
          if (newVal) {
            this.debugMode = !!newVal.debugMode;
          }
        }
      });
    }
  }

  public setDebugMode(enabled: boolean): void {
    this.debugMode = enabled;
  }

  private log(level: TelemetryLog["level"], module: string, message: string, details?: string) {
    const logEntry: TelemetryLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: new Date().toISOString(),
      level,
      module,
      message,
      details,
    };

    this.logs.push(logEntry);
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }

    // Format console output beautifully
    const timeStr = new Date(logEntry.timestamp).toLocaleTimeString();
    const styleMap = {
      DEBUG: "color: #7f8c8d; font-weight: bold;",
      INFO: "color: #2ecc71; font-weight: bold;",
      WARN: "color: #f39c12; font-weight: bold;",
      ERROR: "color: #e74c3c; font-weight: bold;",
    };

    if (level !== "DEBUG" || this.debugMode) {
      console.log(
        `%c[${timeStr}] [${level}] [${module}]%c ${message}`,
        styleMap[level],
        "color: inherit;",
        details ? { details } : ""
      );
    }

    // Attempt to broadcast to background or popup if relevant,
    // but typically background maintains the log store, and runs IndexedDB writes if error.
  }

  public debug(module: string, message: string, details?: string) {
    this.log("DEBUG", module, message, details);
  }

  public info(module: string, message: string, details?: string) {
    this.log("INFO", module, message, details);
  }

  public warn(module: string, message: string, details?: string) {
    this.log("WARN", module, message, details);
  }

  public error(module: string, message: string, details?: string) {
    this.log("ERROR", module, message, details);
  }

  public getLogs(): TelemetryLog[] {
    return [...this.logs];
  }

  public clearLogs(): void {
    this.logs = [];
  }
}

export const logger = new CentralLogger();
