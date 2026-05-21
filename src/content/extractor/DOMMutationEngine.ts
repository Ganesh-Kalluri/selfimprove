/**
 * DOMMutationEngine.ts — Compatibility wrapper redirecting to DOMObservationService
 */

import { domObservationService } from "../dom/DOMObservationService";

export const domMutationEngine = domObservationService;
