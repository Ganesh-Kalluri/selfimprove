/**
 * observer.ts — Compatibility export wrapper for domain-based mutation observer engine
 */

import { domMutationEngine } from "./extractor/DOMMutationEngine";
import { scrapeCurrentQuestion } from "./extractor";

class ObserverDaemonCompat {
  public startObserving(): void {
    domMutationEngine.startObserving(() => scrapeCurrentQuestion());
  }

  public stopObserving(): void {
    domMutationEngine.stopObserving();
  }
}

export const observerDaemon = new ObserverDaemonCompat();
