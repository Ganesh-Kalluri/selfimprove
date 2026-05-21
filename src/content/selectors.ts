/**
 * selectors.ts — Compatibility export wrapper for SelectorRegistry
 */

import { selectorRegistry } from "./extractor/SelectorRegistry";

export const selectorEngine = selectorRegistry;
export { SelectorRegistry, selectorRegistry } from "./extractor/SelectorRegistry";
