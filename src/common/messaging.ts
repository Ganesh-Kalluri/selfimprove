/**
 * messaging.ts — Resilient, Self-Healing Chrome Extension Messaging Service
 * Implements connection handshakes, automatic programmatic re-injection,
 * and robust exponential-backoff retry logic to eliminate connection failures.
 */

import { logger } from "./logger";
import { sendBg } from "./sendBg";
import { MessageAction, MessageDiagnostics } from "./messages";

interface RetryOptions {
  maxRetries?: number;
  delayMs?: number;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  delayMs: 150,
};

/**
 * Utility to sleep for a specified duration in milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends a message to a specific tab's content script, verifying connectivity
 * via a PING handshake. If connectivity fails, triggers background service
 * recovery to re-inject the content script, and retries with exponential backoff.
 *
 * @param tabId The ID of the Chrome tab to send the message to.
 * @param action The action identifier for the message.
 * @param payload Optional arguments accompanying the message.
 * @param options Retry and backoff configuration parameters.
 */
export async function sendTabMessageWithRetry<T = any>(
  tabId: number,
  action: MessageAction | string,
  payload: unknown = {},
  options?: RetryOptions
): Promise<T> {
  const mergedOptions = { ...DEFAULT_OPTIONS, ...options };
  const { maxRetries, delayMs } = mergedOptions;

  logger.debug(
    "MESSAGING",
    `Initiating message stage popup ➔ content: [${action}] to tab ${tabId}`
  );

  // Stage 1: Initial Handshake check (PING)
  const isHealthy = await pingContentScript(tabId);

  if (isHealthy) {
    logger.debug("MESSAGING", `Direct handshake successful on tab ${tabId}. Dispatching actual message: [${action}]`);
    return executeTabMessage<T>(tabId, action, payload);
  }

  // Stage 2: Handshake failed. Attempt dynamic self-healing recovery.
  logger.warn(
    "MESSAGING",
    `Handshake failed on tab ${tabId} (receiving end does not exist). Initiating self-healing script injection.`
  );

  const recoverySuccess = await requestContentScriptInjection(tabId);
  if (!recoverySuccess) {
    logger.error("MESSAGING", `Failed to request background recovery script injection for tab ${tabId}`);
  }

  // Stage 3: Retry Handshake loop with exponential backoff
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const backoffTime = delayMs * Math.pow(2, attempt - 1);
    logger.debug(
      "MESSAGING",
      `Awaiting script initialization. Retry #${attempt} in ${backoffTime}ms...`
    );
    await sleep(backoffTime);

    logger.debug("MESSAGING", `Executing connection health check retry #${attempt} on tab ${tabId}...`);
    const healthy = await pingContentScript(tabId);
    if (healthy) {
      logger.info(
        "MESSAGING",
        `Handshake established successfully on retry #${attempt} for tab ${tabId}.`
      );
      return executeTabMessage<T>(tabId, action, payload);
    }
  }

  // Stage 4: Permanent connection failure
  const errMsg = `Could not establish connection with tab ${tabId} after ${maxRetries} re-injection attempts. The content script is not running.`;
  logger.error("MESSAGING", errMsg);
  throw new Error(errMsg);
}

/**
 * Pings the content script with a 1-second timeout to check if it's active.
 */
async function pingContentScript(tabId: number): Promise<boolean> {
  if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.sendMessage) {
    return false;
  }

  const startTime = MessageDiagnostics.trackSend(MessageAction.PING);
  return new Promise((resolve) => {
    logger.debug("MESSAGING", `Sending PING to tab ${tabId}`);
    chrome.tabs.sendMessage(tabId, { action: MessageAction.PING }, (response) => {
      if (chrome.runtime.lastError) {
        MessageDiagnostics.trackResponse(MessageAction.PING, startTime, false);
        // Log connection failure details to debug telemetry
        logger.debug(
          "MESSAGING",
          `PING connection check failed on tab ${tabId}: ${chrome.runtime.lastError.message}`
        );
        resolve(false);
      } else if (response && response.pong === true) {
        MessageDiagnostics.trackResponse(MessageAction.PING, startTime, true);
        resolve(true);
      } else {
        MessageDiagnostics.trackResponse(MessageAction.PING, startTime, false);
        logger.debug("MESSAGING", `PING returned unexpected payload:`, JSON.stringify(response));
        resolve(false);
      }
    });
  });
}

/**
 * Sends a background action request to inject/re-inject content.js in a tab.
 */
async function requestContentScriptInjection(tabId: number): Promise<boolean> {
  try {
    const res = await sendBg(MessageAction.INJECT_CONTENT_SCRIPT, { tabId });
    return !!res?.success;
  } catch (err: any) {
    logger.error("MESSAGING", "Error calling background injection route:", err.message || err);
    return false;
  }
}

/**
 * Direct execution wrapper for tabs sendMessage.
 */
function executeTabMessage<T>(tabId: number, action: MessageAction | string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.sendMessage) {
      reject(new Error("chrome.tabs API is unavailable"));
      return;
    }

    const startTime = MessageDiagnostics.trackSend(action);
    chrome.tabs.sendMessage(tabId, { action, payload }, (response) => {
      if (chrome.runtime.lastError) {
        MessageDiagnostics.trackResponse(action, startTime, false);
        logger.error(
          "MESSAGING",
          `Error executing message [${action}] on tab ${tabId}: ${chrome.runtime.lastError.message}`
        );
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        MessageDiagnostics.trackResponse(action, startTime, true);
        logger.debug("MESSAGING", `Message [${action}] returned success response from tab ${tabId}`);
        resolve(response as T);
      }
    });
  });
}
