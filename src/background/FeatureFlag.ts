/**
 * FeatureFlag.ts
 * Manages runtime feature toggles for experimental or modular extension behaviors.
 */

import { logger } from "../common/logger";

export interface FeatureFlags {
  diagnosticsOverlay: boolean;
  apiFirstScraping: boolean;
  styleReconstruction: boolean;
  fingerprintLearning: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  diagnosticsOverlay: true,
  apiFirstScraping: true,
  styleReconstruction: true,
  fingerprintLearning: true,
};

export class FeatureFlagManager {
  private flags: FeatureFlags = { ...DEFAULT_FLAGS };

  constructor() {
    this.loadFlags();
  }

  private loadFlags(): void {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_feature_flags"], (result) => {
        if (result.mct_feature_flags) {
          this.flags = { ...DEFAULT_FLAGS, ...result.mct_feature_flags };
        } else {
          chrome.storage.local.set({ mct_feature_flags: DEFAULT_FLAGS });
        }
        logger.info("FEATURE_FLAG", "Feature flags loaded:", JSON.stringify(this.flags));
      });
    }
  }

  public getFlag(key: keyof FeatureFlags): boolean {
    return this.flags[key] ?? DEFAULT_FLAGS[key];
  }

  public getFlags(): FeatureFlags {
    return { ...this.flags };
  }

  public setFlag(key: keyof FeatureFlags, value: boolean): Promise<void> {
    this.flags[key] = value;
    return new Promise((resolve) => {
      chrome.storage.local.set({ mct_feature_flags: this.flags }, () => {
        logger.info("FEATURE_FLAG", `Set flag ${key} to ${value}`);
        resolve();
      });
    });
  }
}

export const featureFlagManager = new FeatureFlagManager();
