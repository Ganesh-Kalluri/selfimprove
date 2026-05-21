/**
 * content.ts — Main Content Script Entrypoint for Testbook Tracker
 * Wireframe routing for message signals and Mutation daemon setups.
 */

import { scrapeCurrentQuestion } from "./extractor";
import { domMutationEngine } from "./extractor/DOMMutationEngine";
import { isInViewport, getQuestionCandidateDiagnostics } from "./extractor/HeuristicMatcher";
import { logger } from "./runtime";
import { MessageAction } from "../common/messages";
import { networkInterceptionService } from "./dom/NetworkInterception";
import { diagnosticsOverlay } from "./diagnostics/DiagnosticsOverlay";

/**
 * Creates a diagnostics dump of page metadata and interesting visual element nodes
 * to help resolve complex scraping issue edge cases.
 */
function dumpDOMStructure(): any {
  const body = document.body;
  const info: any = {
    url: window.location.href,
    title: document.title,
    fullText: (body.innerText || "").substring(0, 3000),
    classesOnPage: [] as string[],
    interestingElements: [] as any[],
    questionCandidateTrace: [] as any[],
  };

  const classSet = new Set<string>();
  const interesting: any[] = [];

  const allElements = Array.from(body.querySelectorAll("*"));
  for (const element of allElements) {
    const el = element as HTMLElement;
    if (el.className && typeof el.className === "string") {
      el.className.split(/\s+/).forEach((c) => {
        if (!c) return;
        classSet.add(c);
        const l = c.toLowerCase();
        if (
          /question|ques|option|answer|solution|correct|incorrect|time|status|badge|content|panel|selected|attempted/.test(
            l
          )
        ) {
          interesting.push({
            class: c,
            tag: el.tagName,
            text: (el.innerText || "").substring(0, 120),
            children: el.children.length,
            visible: isInViewport(el),
          });
        }
      });
    }
  }

  info.classesOnPage = Array.from(classSet).sort();
  info.interestingElements = interesting.slice(0, 80);
  info.questionCandidateTrace = getQuestionCandidateDiagnostics(10);
  return info;
}

// ─── Message Listener routing ────────────────────────────────────────────────

if (typeof chrome !== "undefined" && chrome.runtime) {
  if ((window as any).__MCTRACKER_CONTENT_SCRIPT_INJECTED__) {
    logger.info("CONTENT", "MCTracker Content Script already injected. Skipping double-initialization.");
  } else {
    (window as any).__MCTRACKER_CONTENT_SCRIPT_INJECTED__ = true;
 
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.action === MessageAction.PING) {
        logger.debug("CONTENT", "Received PING connection check. Responding with PONG.");
        sendResponse({ success: true, pong: true });
        return false;
      }

      if (message.action === MessageAction.SCRAPE_QUESTION) {
        scrapeCurrentQuestion()
          .then((data) => {
            sendResponse({ success: true, data });
          })
          .catch((err) => {
            logger.error("CONTENT", "Failed scraping task invocation", err.message || err);
            sendResponse({ success: false, error: err.message || "Failed scraping layout" });
          });
        return true; // Keep channel open for async response
      }

      if (message.action === MessageAction.DUMP_DOM) {
        try {
          const diagnostics = dumpDOMStructure();
          sendResponse({ success: true, data: diagnostics });
        } catch (err: any) {
          sendResponse({ success: false, error: err.message || "Failed compiling DOM dump" });
        }
        return true;
      }
    });

    // Start network interceptor
    networkInterceptionService.inject();

    // Render diagnostics overlay if feature flag enabled
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(["mct_feature_flags"], (result) => {
        const flags = result.mct_feature_flags;
        const enabled = flags ? !!flags.diagnosticsOverlay : true;
        if (enabled) {
          diagnosticsOverlay.render();
        }
      });

      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.mct_feature_flags) {
          const newFlags = changes.mct_feature_flags.newValue;
          if (newFlags && newFlags.diagnosticsOverlay) {
            diagnosticsOverlay.render();
          } else if (newFlags && newFlags.diagnosticsOverlay === false) {
            const root = document.getElementById("mct-diagnostics-root");
            if (root) root.remove();
          }
        }
      });
    }

    // Start background monitoring observers automatically
    domMutationEngine.startObserving(() => scrapeCurrentQuestion());
    logger.info("CONTENT", "Testbook Content Script successfully initialized and active.");
  }
}
