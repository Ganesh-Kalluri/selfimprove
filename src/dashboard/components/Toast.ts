/**
 * Toast.ts — Toast Notification System
 */

import { sanitizeHtml } from "../../common/sanitize";

export function showToast(message: string, type: "success" | "error" | "info" = "info", durationMs = 3000) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  
  let icon = "ℹ️";
  if (type === "success") icon = "✅";
  if (type === "error") icon = "❌";

  toast.innerHTML = `<span class="toast-icon">${icon}</span><span class="toast-message">${sanitizeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("hide");
    toast.addEventListener("animationend", () => {
      toast.remove();
    });
  }, durationMs);
}
