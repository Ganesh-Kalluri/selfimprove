/**
 * SettingsManager.ts
 * Manages loading, saving, validating, and applying default settings for MCTracker.
 */

import { Settings } from "../common/types";
import { logger } from "../common/logger";

export const STORAGE_KEY_SETTINGS = "mct_settings";

export const DEFAULT_SETTINGS: Settings = {
  sections: [
    "Quantitative Aptitude",
    "Reasoning Ability",
    "English Language",
    "General Awareness",
    "Computer Knowledge",
  ],
  autoScrapeEnabled: true,
  debugMode: false,
};

export class SettingsManager {
  /**
   * Initializes default settings if not already present.
   */
  public async initSettings(): Promise<void> {
    return new Promise<void>((resolve) => {
      chrome.storage.local.get([STORAGE_KEY_SETTINGS], (result) => {
        if (!result[STORAGE_KEY_SETTINGS]) {
          chrome.storage.local.set({ [STORAGE_KEY_SETTINGS]: DEFAULT_SETTINGS }, () => {
            logger.info("SETTINGS_MANAGER", "Initialized default settings");
            resolve();
          });
        } else {
          logger.info("SETTINGS_MANAGER", "Existing settings detected");
          resolve();
        }
      });
    });
  }

  /**
   * Retrieves the current settings.
   */
  public async getSettings(): Promise<Settings> {
    return new Promise<Settings>((resolve) => {
      chrome.storage.local.get([STORAGE_KEY_SETTINGS], (result) => {
        resolve(result[STORAGE_KEY_SETTINGS] || DEFAULT_SETTINGS);
      });
    });
  }

  /**
   * Saves new settings, performing validation.
   */
  public async saveSettings(payload: unknown): Promise<Settings> {
    const newSettings = this.normalizeSettings(payload);
    return new Promise<Settings>((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY_SETTINGS]: newSettings }, () => {
        logger.setDebugMode(!!newSettings.debugMode);
        logger.info("SETTINGS_MANAGER", "Saved settings successfully");
        resolve(newSettings);
      });
    });
  }

  /**
   * Safe check for records.
   */
  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /**
   * Normalizes incoming settings payload.
   */
  public normalizeSettings(payload: unknown): Settings {
    if (!this.isRecord(payload)) return DEFAULT_SETTINGS;
    
    const sections = Array.isArray(payload.sections)
      ? payload.sections
          .filter((section): section is string => typeof section === "string")
          .map((section) => section.trim())
          .filter(Boolean)
          .slice(0, 20)
      : DEFAULT_SETTINGS.sections;

    return {
      sections: sections.length > 0 ? sections : DEFAULT_SETTINGS.sections,
      autoScrapeEnabled:
        typeof payload.autoScrapeEnabled === "boolean"
          ? payload.autoScrapeEnabled
          : DEFAULT_SETTINGS.autoScrapeEnabled,
      debugMode:
        typeof payload.debugMode === "boolean" ? payload.debugMode : DEFAULT_SETTINGS.debugMode,
    };
  }
}

export const settingsManager = new SettingsManager();
