/**
 * wellbeing.ts — Screen-Time Session Tracker & Wellbeing Advisors
 */

import { ScreenSession } from "./types";
import { sendBg } from "./sendBg";

export interface WellbeingSettings {
  enabled: boolean;
  hydrationInterval: number; // in minutes
  eyeInterval: number; // in minutes
  postureInterval: number; // in minutes
  dailyLimit: number; // in minutes
}

export const DEFAULT_WELLBEING_SETTINGS: WellbeingSettings = {
  enabled: true,
  hydrationInterval: 30,
  eyeInterval: 20,
  postureInterval: 30,
  dailyLimit: 120,
};

export class SessionTracker {
  private sessionId: string;
  private startTime: Date;
  private activeSeconds = 0;
  private timerId: any = null;
  private lastSaveTime: Date;
  private onTickCallback?: (formattedTime: string, activeSeconds: number) => void;

  constructor() {
    this.sessionId = "sess_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    this.startTime = new Date();
    this.lastSaveTime = new Date();
  }

  /**
   * Starts tracking active screen time.
   */
  public start(onTick?: (formattedTime: string, activeSeconds: number) => void) {
    if (this.timerId) return;
    this.onTickCallback = onTick;
    this.timerId = setInterval(() => this.tick(), 1000);
    this.saveSession(); // initial save
  }

  /**
   * Stops tracking and saves session.
   */
  public async stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    await this.saveSession(true);
  }

  private tick() {
    this.activeSeconds++;
    const formatted = this.getFormattedDuration();
    if (this.onTickCallback) {
      this.onTickCallback(formatted, this.activeSeconds);
    }

    // Auto-save every 10 seconds
    if (this.activeSeconds % 10 === 0) {
      this.saveSession();
    }
  }

  private getFormattedDuration(): string {
    const hrs = Math.floor(this.activeSeconds / 3600);
    const mins = Math.floor((this.activeSeconds % 3600) / 60);
    const secs = this.activeSeconds % 60;
    return [
      String(hrs).padStart(2, "0"),
      String(mins).padStart(2, "0"),
      String(secs).padStart(2, "0"),
    ].join(":");
  }

  private async saveSession(isEnd = false) {
    const date = this.startTime.toISOString().split("T")[0];
    const session: ScreenSession = {
      id: this.sessionId,
      startTime: this.startTime.toISOString(),
      endTime: isEnd ? new Date().toISOString() : null,
      activeSeconds: this.activeSeconds,
      date,
    };

    try {
      await sendBg("SAVE_SESSION", session);
      this.lastSaveTime = new Date();
    } catch (_) {
      // Ignore background message failures during active ticks
    }
  }
}

export class WellbeingReminder {
  private lastHydration: number = Date.now();
  private lastEyeBreak: number = Date.now();
  private lastPosture: number = Date.now();
  private reminderTimer: any = null;
  private settings: WellbeingSettings = { ...DEFAULT_WELLBEING_SETTINGS };

  private onAlertCallback?: (type: "hydration" | "eye" | "posture" | "limit", message: string, icon: string) => void;

  /**
   * Loads settings and starts checking wellbeing thresholds.
   */
  public async start(
    onAlert: (type: "hydration" | "eye" | "posture" | "limit", message: string, icon: string) => void
  ) {
    this.onAlertCallback = onAlert;
    await this.loadSettings();

    if (this.reminderTimer) clearInterval(this.reminderTimer);
    this.reminderTimer = setInterval(() => this.checkReminders(), 5000); // Check every 5s
  }

  public stop() {
    if (this.reminderTimer) {
      clearInterval(this.reminderTimer);
      this.reminderTimer = null;
    }
  }

  public async updateSettings(newSettings: Partial<WellbeingSettings>) {
    this.settings = { ...this.settings, ...newSettings };
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ mct_wellbeing_settings: this.settings }, () => resolve());
      });
    }
  }

  public async loadSettings() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const res = await new Promise<any>((resolve) => {
        chrome.storage.local.get(["mct_wellbeing_settings"], (result) => resolve(result));
      });
      if (res && res.mct_wellbeing_settings) {
        this.settings = { ...DEFAULT_WELLBEING_SETTINGS, ...res.mct_wellbeing_settings };
      }
    }
  }

  public resetReminder(type: "hydration" | "eye" | "posture") {
    const now = Date.now();
    if (type === "hydration") this.lastHydration = now;
    if (type === "eye") this.lastEyeBreak = now;
    if (type === "posture") this.lastPosture = now;
  }

  private async checkReminders() {
    if (!this.settings.enabled) return;

    const now = Date.now();
    
    // Check hydration
    const hydrationMs = this.settings.hydrationInterval * 60000;
    if (now - this.lastHydration >= hydrationMs) {
      if (this.onAlertCallback) {
        this.onAlertCallback("hydration", "Stay hydrated! Take a sip of water now.", "💧");
      }
      this.lastHydration = now; // Auto-reset or let UI reset it
    }

    // Check eye break
    const eyeMs = this.settings.eyeInterval * 60000;
    if (now - this.lastEyeBreak >= eyeMs) {
      if (this.onAlertCallback) {
        this.onAlertCallback("eye", "Eye break! Look at something 20 feet away for 20 seconds.", "👁️");
      }
      this.lastEyeBreak = now;
    }

    // Check posture
    const postureMs = this.settings.postureInterval * 60000;
    if (now - this.lastPosture >= postureMs) {
      if (this.onAlertCallback) {
        this.onAlertCallback("posture", "Posture check! Sit up straight, adjust shoulders, stretch.", "🧘");
      }
      this.lastPosture = now;
    }

    // Check daily limit (fetch all active sessions for today)
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const res = await sendBg("GET_SESSIONS", { dateFrom: todayStr, dateTo: todayStr });
      if (res?.success && Array.isArray(res.sessions)) {
        const totalSecs = res.sessions.reduce((sum: number, s: any) => sum + s.activeSeconds, 0);
        const limitMs = this.settings.dailyLimit * 60;
        if (totalSecs >= limitMs) {
          if (this.onAlertCallback) {
            this.onAlertCallback("limit", "Daily screen-time limit reached! Consider taking a break.", "⚠️");
          }
        }
      }
    } catch (_) {
      // Ignore
    }
  }
}
