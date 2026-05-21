/**
 * scripting.ts — Resilient fallback on-demand script injection helper
 */

import { logger } from "../common/logger";

/**
 * Programmatically injects the content script into a specific tab.
 * Useful if the user installs the extension while already having a testbook tab open
 * or if the static injection didn't register in time.
 */
export async function injectContentScriptIntoTab(tabId: number): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.scripting || !chrome.scripting.executeScript) {
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
    logger.info("SCRIPTING", `Injected content script programmatically into tab ${tabId}`);
  } catch (err: any) {
    logger.debug(
      "SCRIPTING",
      `Could not inject into tab ${tabId} (might be restricted page)`,
      err.message || err
    );
  }
}
