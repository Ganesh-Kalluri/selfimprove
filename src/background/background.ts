/**
 * background.ts
 * Entrypoint orchestration service worker for MCTracker.
 * Sets up life-cycle events, legacy data migrations, and forwards messaging directly to MessageRouter.
 */

import { storage } from "../services/StorageService";
import { settingsManager } from "./SettingsManager";
import { messageRouter } from "./MessageRouter";
import { logger } from "../common/logger";

if (typeof chrome !== "undefined" && chrome.runtime) {
  // ─── Lifecycle Setup & Upgrades ──────────────────────────────────────────────
  chrome.runtime.onInstalled.addListener(async () => {
    logger.info("BACKGROUND", "Extension installed or updated.");
    
    // Initialize defaults if they are missing
    await settingsManager.initSettings();

    // Run safe migrations from chrome.storage to IndexedDB
    await storage.migrateLegacyData();
  });

  // ─── Central Message Orchestration Routing ────────────────────────────────────
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    return messageRouter.handleMessage(message, sender, sendResponse);
  });
}
