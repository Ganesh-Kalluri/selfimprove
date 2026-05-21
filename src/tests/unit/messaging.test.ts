/**
 * messaging.test.ts — Unit tests for the self-healing messaging and re-injection engine
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendTabMessageWithRetry } from "../../common/messaging";

describe("Messaging Engine - Self-Healing & Resilience", () => {
  let sendMessageMock: any;
  let runtimeSendMessageMock: any;
  let originalChrome: any;

  beforeEach(() => {
    // Preserve original chrome global
    originalChrome = (global as any).chrome;

    sendMessageMock = vi.fn();
    runtimeSendMessageMock = vi.fn();

    // Set up mocked chrome workspace
    (global as any).chrome = {
      runtime: {
        lastError: null,
        sendMessage: runtimeSendMessageMock,
      },
      tabs: {
        sendMessage: sendMessageMock,
      },
    };
  });

  afterEach(() => {
    (global as any).chrome = originalChrome;
    vi.restoreAllMocks();
  });

  it("should successfully deliver the message immediately on a successful handshake", async () => {
    // Mock successful PING handshake
    sendMessageMock.mockImplementationOnce((tabId: number, msg: any, callback: any) => {
      expect(msg.action).toBe("PING");
      callback({ success: true, pong: true });
    });

    // Mock successful SCRAPE_QUESTION dispatch
    sendMessageMock.mockImplementationOnce((tabId: number, msg: any, callback: any) => {
      expect(msg.action).toBe("SCRAPE_QUESTION");
      callback({ success: true, data: { id: "test_question" } });
    });

    const result = await sendTabMessageWithRetry(123, "SCRAPE_QUESTION", {});

    expect(result).toEqual({ success: true, data: { id: "test_question" } });
    expect(sendMessageMock).toHaveBeenCalledTimes(2);
    expect(runtimeSendMessageMock).not.toHaveBeenCalled();
  });

  it("should request script re-injection on handshake failure, then deliver message after a successful retry", async () => {
    // 1st call: PING check fails (Receiving end does not exist)
    sendMessageMock.mockImplementationOnce((tabId: number, msg: any, callback: any) => {
      expect(msg.action).toBe("PING");
      chrome.runtime.lastError = { message: "Could not establish connection. Receiving end does not exist." };
      callback(undefined);
    });

    // Mock background re-injection response
    runtimeSendMessageMock.mockImplementation((msg: any, callback: any) => {
      expect(msg.action).toBe("INJECT_CONTENT_SCRIPT");
      expect(msg.payload.tabId).toBe(123);
      callback({ success: true });
    });

    // 2nd call (inside retry loop): PING check succeeds
    sendMessageMock.mockImplementationOnce((tabId: number, msg: any, callback: any) => {
      expect(msg.action).toBe("PING");
      chrome.runtime.lastError = null; // Clear error
      callback({ success: true, pong: true });
    });

    // 3rd call: Actual message dispatch succeeds
    sendMessageMock.mockImplementationOnce((tabId: number, msg: any, callback: any) => {
      expect(msg.action).toBe("SCRAPE_QUESTION");
      callback({ success: true, data: { id: "healed_question" } });
    });

    const result = await sendTabMessageWithRetry(
      123,
      "SCRAPE_QUESTION",
      {},
      { maxRetries: 3, delayMs: 2 }
    );

    expect(result).toEqual({ success: true, data: { id: "healed_question" } });
    expect(runtimeSendMessageMock).toHaveBeenCalledTimes(1);
    expect(sendMessageMock).toHaveBeenCalledTimes(3);
  });

  it("should throw a clean connection exception if the content script fails to recover after all retries", async () => {
    // Mock persistent PING check failures
    sendMessageMock.mockImplementation((tabId: number, msg: any, callback: any) => {
      chrome.runtime.lastError = { message: "Could not establish connection. Receiving end does not exist." };
      callback(undefined);
    });

    // Mock background re-injection response
    runtimeSendMessageMock.mockImplementation((msg: any, callback: any) => {
      callback({ success: true });
    });

    await expect(
      sendTabMessageWithRetry(123, "SCRAPE_QUESTION", {}, { maxRetries: 3, delayMs: 2 })
    ).rejects.toThrow(
      "Could not establish connection with tab 123 after 3 re-injection attempts."
    );

    expect(runtimeSendMessageMock).toHaveBeenCalledTimes(1);
    // 1 initial ping + 3 retries = 4 attempts total
    expect(sendMessageMock).toHaveBeenCalledTimes(4);
  });
});
