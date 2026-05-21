/**
 * wellbeing.test.ts — Unit tests for Screen-Time Wellbeing & Reminders
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SessionTracker, WellbeingReminder, DEFAULT_WELLBEING_SETTINGS } from "../../common/wellbeing";
import * as sendBgModule from "../../common/sendBg";

// Mock sendBg
vi.mock("../../common/sendBg", () => ({
  sendBg: vi.fn(),
}));

describe("Wellbeing Tracker & Reminder System", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();

    // Mock chrome storage
    const storageStore: Record<string, any> = {};
    globalThis.chrome = {
      storage: {
        local: {
          get: vi.fn((keys, callback) => {
            const result: Record<string, any> = {};
            if (Array.isArray(keys)) {
              keys.forEach((k) => {
                result[k] = storageStore[k];
              });
            } else if (typeof keys === "string") {
              result[keys] = storageStore[keys];
            } else {
              Object.assign(result, storageStore);
            }
            callback(result);
          }),
          set: vi.fn((data, callback) => {
            Object.assign(storageStore, data);
            if (callback) callback();
          }),
        },
      },
    } as any;
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).chrome;
  });

  describe("SessionTracker", () => {
    it("should start ticking and trigger callbacks", () => {
      const tracker = new SessionTracker();
      const onTick = vi.fn();

      tracker.start(onTick);
      
      // Advance by 3 seconds
      vi.advanceTimersByTime(3000);

      expect(onTick).toHaveBeenCalledTimes(3);
      expect(onTick).toHaveBeenLastCalledWith("00:00:03", 3);
      
      tracker.stop();
    });

    it("should trigger background save on start and every 10 seconds", () => {
      const tracker = new SessionTracker();
      tracker.start();

      expect(sendBgModule.sendBg).toHaveBeenCalledWith("SAVE_SESSION", expect.any(Object));
      vi.mocked(sendBgModule.sendBg).mockClear();

      // Tick 9 times -> total 9s. No auto-save yet.
      vi.advanceTimersByTime(9000);
      expect(sendBgModule.sendBg).not.toHaveBeenCalled();

      // Tick 1 more time -> total 10s. Auto-save triggers.
      vi.advanceTimersByTime(1000);
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("SAVE_SESSION", expect.any(Object));
      
      tracker.stop();
    });
  });

  describe("WellbeingReminder", () => {
    it("should load default settings if chrome local storage is empty", async () => {
      const reminder = new WellbeingReminder();
      await reminder.loadSettings();

      expect(chrome.storage.local.get).toHaveBeenCalledWith(
        ["mct_wellbeing_settings"],
        expect.any(Function)
      );
      // Defaults should be loaded
      expect((reminder as any).settings.hydrationInterval).toBe(30);
    });

    it("should alert for hydration check after the specified interval", async () => {
      const reminder = new WellbeingReminder();
      const alertCallback = vi.fn();
      
      // Mock custom settings: hydration interval of 1 minute
      await reminder.updateSettings({
        enabled: true,
        hydrationInterval: 1, // 1 minute
        eyeInterval: 60,
        postureInterval: 60,
        dailyLimit: 600,
      });

      await reminder.start(alertCallback);

      // Advance by 30 seconds -> no alert
      vi.advanceTimersByTime(30000);
      expect(alertCallback).not.toHaveBeenCalled();

      // Advance by another 35 seconds -> total 65s (exceeds 1 min)
      vi.advanceTimersByTime(35000);
      expect(alertCallback).toHaveBeenCalledWith("hydration", expect.stringContaining("water"), "💧");
      
      reminder.stop();
    });

    it("should alert for eye breaks based on eye interval setting", async () => {
      const reminder = new WellbeingReminder();
      const alertCallback = vi.fn();

      await reminder.updateSettings({
        enabled: true,
        hydrationInterval: 60,
        eyeInterval: 2, // 2 minutes
        postureInterval: 60,
        dailyLimit: 600,
      });

      await reminder.start(alertCallback);

      // Advance by 1 minute 50 seconds -> no alert
      vi.advanceTimersByTime(110000);
      expect(alertCallback).not.toHaveBeenCalled();

      // Advance past 2 minutes
      vi.advanceTimersByTime(20000);
      expect(alertCallback).toHaveBeenCalledWith("eye", expect.stringContaining("feet away"), "👁️");

      reminder.stop();
    });

    it("should check daily limit by fetching screen sessions from background", async () => {
      const reminder = new WellbeingReminder();
      const alertCallback = vi.fn();

      // Mock settings: limit is 60 minutes
      await reminder.updateSettings({
        enabled: true,
        hydrationInterval: 60,
        eyeInterval: 60,
        postureInterval: 60,
        dailyLimit: 60, // 60 mins = 3600 secs
      });

      // Mock return sessions: user has 4000 active seconds today
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({
        success: true,
        sessions: [
          { id: "s1", date: "2026-05-21", activeSeconds: 4000 },
        ],
      });

      await reminder.start(alertCallback);

      // Force run checkReminders
      await (reminder as any).checkReminders();

      expect(alertCallback).toHaveBeenCalledWith("limit", expect.stringContaining("Daily screen-time limit"), "⚠️");
      reminder.stop();
    });
  });
});
