/**
 * render-validator.ts — Pre-Render Validation
 * Validates LaTeX structures using a lightweight KaTeX syntax validation
 * and handles fallbacks to MathJax.
 */

import katex from "katex";
import { repairLatex } from "./repair";

export interface RenderValidationResult {
  isValid: boolean;
  latex: string;
  isRepaired: boolean;
  renderer: "katex" | "mathjax";
  error?: string;
}

/**
 * Validates and repairs LaTeX math expressions for target renderers.
 */
export function validateAndPrepareLatex(rawLatex: string): RenderValidationResult {
  if (!rawLatex) {
    return { isValid: true, latex: "", isRepaired: false, renderer: "katex" };
  }

  // 1. Try raw LaTeX on KaTeX
  try {
    katex.renderToString(rawLatex, { throwOnError: true });
    return {
      isValid: true,
      latex: rawLatex,
      isRepaired: false,
      renderer: "katex"
    };
  } catch (firstErr: any) {
    // 2. Try self-healing LaTeX Repair Engine
    const repaired = repairLatex(rawLatex);
    try {
      katex.renderToString(repaired, { throwOnError: true });
      return {
        isValid: true,
        latex: repaired,
        isRepaired: true,
        renderer: "katex"
      };
    } catch (secondErr: any) {
      // 3. Fall back to MathJax as the ultimate recovery renderer
      return {
        isValid: false,
        latex: repaired,
        isRepaired: true,
        renderer: "mathjax",
        error: `KaTeX fail: ${firstErr.message || firstErr}; Repaired KaTeX fail: ${secondErr.message || secondErr}`
      };
    }
  }
}
