/**
 * WellbeingAdvisor.ts — Screen-Time & Mental Wellbeing Controller Component
 */

import { store } from "../store/DashboardStore";
import {
  SessionTracker,
  WellbeingReminder,
  WellbeingSettings
} from "../../common/wellbeing";
import { ScreenSession } from "../../common/types";
import { sendBg } from "../../common/sendBg";
import { showToast } from "./Toast";

export class WellbeingAdvisor {
  private static sessionTracker: SessionTracker | null = null;
  private static wellbeingReminder: WellbeingReminder | null = null;
  private static otherSessionsTodaySeconds = 0;

  public static init(): void {
    const panel = document.getElementById("wellbeing-panel");
    const toggle = document.getElementById("wellbeing-toggle");
    const sessionBadge = document.getElementById("session-badge");
    const todayTimeBig = document.getElementById("today-time-big");
    const enabledChk = document.getElementById("wb-enabled") as HTMLInputElement;
    const hydrationSel = document.getElementById("wb-hydration-interval") as HTMLSelectElement;
    const eyeSel = document.getElementById("wb-eye-interval") as HTMLSelectElement;
    const postureSel = document.getElementById("wb-posture-interval") as HTMLSelectElement;
    const limitSel = document.getElementById("wb-daily-limit") as HTMLSelectElement;

    const reminderToast = document.getElementById("wellbeing-reminder-toast");
    const reminderIcon = document.getElementById("reminder-icon");
    const reminderMsg = document.getElementById("reminder-message");
    const reminderDismiss = document.getElementById("reminder-dismiss");

    if (!panel || !toggle) return;

    toggle.addEventListener("click", () => {
      const isCollapsed = panel.classList.toggle("collapsed");
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ mct_wellbeing_panel_collapsed: isCollapsed });
      }
    });

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_wellbeing_panel_collapsed"], (result) => {
        if (result && typeof result.mct_wellbeing_panel_collapsed === "boolean") {
          panel.classList.toggle("collapsed", result.mct_wellbeing_panel_collapsed);
        }
      });
    }

    this.sessionTracker = new SessionTracker();
    this.sessionTracker.start((formattedTime, activeSeconds) => {
      const currentSessionMins = Math.floor(activeSeconds / 60);
      const totalTodayMins = Math.floor(this.otherSessionsTodaySeconds / 60) + currentSessionMins;
      store.setSessionStats(`Session: ${formattedTime}`, totalTodayMins);
    });

    const loadSessionsData = async () => {
      try {
        const todayStr = new Date().toISOString().split("T")[0];
        const res = await sendBg("GET_SESSIONS", { dateFrom: todayStr, dateTo: todayStr });
        if (res?.success && Array.isArray(res.sessions)) {
          const otherSessions = res.sessions.filter(
            (s: any) => s.id !== (this.sessionTracker as any).sessionId
          );
          this.otherSessionsTodaySeconds = otherSessions.reduce(
            (sum: number, s: any) => sum + s.activeSeconds,
            0
          );
          const currentSessionMins = this.sessionTracker
            ? Math.floor((this.sessionTracker as any).activeSeconds / 60)
            : 0;
          const totalTodayMins = Math.floor(this.otherSessionsTodaySeconds / 60) + currentSessionMins;
          store.setSessionStats(
            sessionBadge?.textContent || "Session: 00:00:00",
            totalTodayMins
          );
        }
      } catch (_) {
        // Ignore
      }
    };

    loadSessionsData();
    this.drawTrends();

    this.wellbeingReminder = new WellbeingReminder();

    const alertHandler = (
      type: "hydration" | "eye" | "posture" | "limit",
      message: string,
      icon: string
    ) => {
      if (reminderToast && reminderIcon && reminderMsg) {
        reminderIcon.textContent = icon;
        reminderMsg.textContent = message;
        reminderToast.classList.remove("hidden");

        if (reminderDismiss) {
          (reminderDismiss as any).dataset.alertType = type;
        }
      }
    };

    this.wellbeingReminder.start(alertHandler);

    const saveWbSettings = async () => {
      if (!this.wellbeingReminder) return;
      const settings: Partial<WellbeingSettings> = {
        enabled: enabledChk ? enabledChk.checked : true,
        hydrationInterval: hydrationSel ? parseInt(hydrationSel.value, 10) : 30,
        eyeInterval: eyeSel ? parseInt(eyeSel.value, 10) : 20,
        postureInterval: postureSel ? parseInt(postureSel.value, 10) : 30,
        dailyLimit: limitSel ? parseInt(limitSel.value, 10) : 120
      };
      await this.wellbeingReminder.updateSettings(settings);
      if (!settings.enabled && reminderToast) {
        reminderToast.classList.add("hidden");
      }
      showToast("Wellbeing settings updated", "success");
    };

    if (enabledChk) {
      enabledChk.addEventListener("change", saveWbSettings);
    }
    [hydrationSel, eyeSel, postureSel, limitSel].forEach((sel) => {
      if (sel) sel.addEventListener("change", saveWbSettings);
    });

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_wellbeing_settings"], (result) => {
        if (result && result.mct_wellbeing_settings) {
          const settings: WellbeingSettings = result.mct_wellbeing_settings;
          if (enabledChk) enabledChk.checked = !!settings.enabled;
          if (hydrationSel) hydrationSel.value = String(settings.hydrationInterval || 30);
          if (eyeSel) eyeSel.value = String(settings.eyeInterval || 20);
          if (postureSel) postureSel.value = String(settings.postureInterval || 30);
          if (limitSel) limitSel.value = String(settings.dailyLimit || 120);
        }
      });
    }

    if (reminderDismiss && reminderToast) {
      reminderDismiss.addEventListener("click", () => {
        reminderToast.classList.add("hidden");
        const type = (reminderDismiss as any).dataset.alertType;
        if (type && type !== "limit" && this.wellbeingReminder) {
          this.wellbeingReminder.resetReminder(type);
        }
      });
    }

    // Subscribe to store to display session details dynamically
    store.subscribe((state) => {
      if (sessionBadge) {
        sessionBadge.textContent = state.sessionTime;
      }
      if (todayTimeBig) {
        todayTimeBig.textContent = `${state.todayFocusTime}m`;
      }
    });

    window.addEventListener("beforeunload", async () => {
      if (this.sessionTracker) {
        await this.sessionTracker.stop();
      }
      if (this.wellbeingReminder) {
        this.wellbeingReminder.stop();
      }
    });
  }

  private static async drawTrends(): Promise<void> {
    const weeklyBars = document.getElementById("weekly-bars");
    const monthlyBars = document.getElementById("monthly-bars");

    try {
      const res = await sendBg("GET_SESSIONS", {});
      if (res?.success && Array.isArray(res.sessions)) {
        const sessions: ScreenSession[] = res.sessions;

        const last7Days: { dateLabel: string; mins: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateStr = d.toISOString().split("T")[0];
          const dayLabel = d.toLocaleDateString("en-US", { weekday: "narrow" });

          const daySecs = sessions
            .filter((s) => s.date === dateStr)
            .reduce((sum, s) => sum + s.activeSeconds, 0);
          last7Days.push({ dateLabel: dayLabel, mins: Math.round(daySecs / 60) });
        }

        const maxMinsWeekly = Math.max(...last7Days.map((d) => d.mins), 60);
        if (weeklyBars) {
          weeklyBars.innerHTML = last7Days
            .map((day) => {
              const heightPct = Math.min(100, Math.round((day.mins / maxMinsWeekly) * 100));
              return `
                <div class="trend-bar-item" title="${day.mins} mins focused">
                  <div class="trend-bar-fill-wrap">
                    <div class="trend-bar-fill" style="height:${heightPct}%;background:linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%);"></div>
                  </div>
                  <div class="trend-bar-pct" style="font-size:9px;color:var(--text-muted);">${day.mins}m</div>
                  <div class="trend-bar-label" style="font-size:10px;">${day.dateLabel}</div>
                </div>
              `;
            })
            .join("");
        }

        const monthlyBlocks: { label: string; mins: number }[] = [];
        for (let i = 4; i >= 0; i--) {
          let blockSecs = 0;
          for (let j = 0; j < 6; j++) {
            const d = new Date();
            d.setDate(d.getDate() - (i * 6 + j));
            const dateStr = d.toISOString().split("T")[0];
            blockSecs += sessions
              .filter((s) => s.date === dateStr)
              .reduce((sum, s) => sum + s.activeSeconds, 0);
          }
          monthlyBlocks.push({ label: `W${5 - i}`, mins: Math.round(blockSecs / 60) });
        }

        const maxMinsMonthly = Math.max(...monthlyBlocks.map((d) => d.mins), 120);
        if (monthlyBars) {
          monthlyBars.innerHTML = monthlyBlocks
            .map((block) => {
              const heightPct = Math.min(100, Math.round((block.mins / maxMinsMonthly) * 100));
              return `
                <div class="trend-bar-item" title="${block.mins} mins focused">
                  <div class="trend-bar-fill-wrap">
                    <div class="trend-bar-fill" style="height:${heightPct}%;background:linear-gradient(180deg, #8b5cf6 0%, #6d28d9 100%);"></div>
                  </div>
                  <div class="trend-bar-pct" style="font-size:9px;color:var(--text-muted);">${block.mins}m</div>
                  <div class="trend-bar-label" style="font-size:10px;">${block.label}</div>
                </div>
              `;
            })
            .join("");
        }
      }
    } catch (_) {
      // Ignore
    }
  }
}
