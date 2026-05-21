/**
 * sendBg.ts — Shared Background Messenger Helper
 */

import { MessageAction, MessageDiagnostics } from "./messages";

export function sendBg(action: MessageAction | string, payload: unknown = {}): Promise<any> {
  return new Promise((resolve) => {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      const startTime = MessageDiagnostics.trackSend(action);
      chrome.runtime.sendMessage({ action, payload }, (response) => {
        // Handle runtime.lastError if needed
        if (chrome.runtime.lastError) {
          MessageDiagnostics.trackResponse(action, startTime, false);
          console.warn("[sendBg] error:", chrome.runtime.lastError.message);
          resolve({ success: false, error: chrome.runtime.lastError.message });
        } else {
          MessageDiagnostics.trackResponse(action, startTime, true);
          resolve(response);
        }
      });
    } else {
      resolve({ success: false, error: "chrome.runtime unavailable" });
    }
  });
}
