/**
 * CalculusPlugin.ts — Parser Plugin for Calculus Notations
 * Handles integrals, partial differentials, contours, limits, derivatives, nabla, laplacians.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";

export class CalculusPlugin implements ParserPlugin {
  public name = "CalculusPlugin";
  public priority = 75;

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    return (
      trimmed.includes("∫") ||
      trimmed.includes("∬") ||
      trimmed.includes("∮") ||
      trimmed.includes("∂") ||
      trimmed.includes("∇") ||
      trimmed.includes("lim") ||
      /int|partial|diff|grad|div|curl|nabla/i.test(trimmed)
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Handle integral symbols
    if (trimmed.includes("∫")) {
      const match = trimmed.match(/^[∫]\s*([^d]+)\s*d([a-z])\s*$/i);
      if (match) {
        return {
          latex: `\\int {${match[1].trim()}} \\, d${match[2]}`,
          confidence: 0.95
        };
      }
    }

    // Limit notation lim_(x -> a) f(x)
    if (trimmed.startsWith("lim")) {
      const match = trimmed.match(/^lim\s+([A-Za-z0-9_]+)\s*(?:->|\\rightarrow|\\to|→)\s*([A-Za-z0-9]+)\s+(.+)$/i);
      if (match) {
        return {
          latex: `\\lim_{${match[1]} \\to ${match[2]}} ${match[3]}`,
          confidence: 0.90
        };
      }
    }

    // Partial derivatives dy/dx or df/dx
    const partialMatch = trimmed.match(/^d([a-zA-Z])\s*\/\s*d([a-zA-Z])$/);
    if (partialMatch) {
      return {
        latex: `\\frac{d${partialMatch[1]}}{d${partialMatch[2]}}`,
        confidence: 0.90
      };
    }

    return null;
  }
}
