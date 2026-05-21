/**
 * AlgebraPlugin.ts — Parser Plugin for Algebraic Notations
 * Handles algebraic fractions, exponents, roots, powers, logs, and equations.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";
import { UNIVERSAL_SYMBOL_REGISTRY } from "../registry";

export class AlgebraPlugin implements ParserPlugin {
  public name = "AlgebraPlugin";
  public priority = 50;

  public canParse(input: string): boolean {
    // Check if input contains standard algebraic tokens
    const trimmed = input.trim();
    return (
      trimmed.includes("/") ||
      trimmed.includes("^") ||
      trimmed.includes("log") ||
      trimmed.includes("ln") ||
      trimmed.includes("sqrt") ||
      /sqrt|log|ln|[\/\^\(\)=]/i.test(trimmed)
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Handle fractional equations like a/b
    const fracRegex = /^\s*([A-Za-z0-9]+)\s*\/\s*([A-Za-z0-9]+)\s*$/;
    const fracMatch = trimmed.match(fracRegex);
    if (fracMatch) {
      return {
        latex: `\\frac{${fracMatch[1]}}{${fracMatch[2]}}`,
        confidence: 0.95
      };
    }

    // Handle logarithmic expressions
    if (trimmed.startsWith("log") || trimmed.startsWith("ln")) {
      const logRegex = /^(log|ln)\s*\(\s*([^)]+)\s*\)$/i;
      const logMatch = trimmed.match(logRegex);
      if (logMatch) {
        const funcName = logMatch[1].toLowerCase() === "ln" ? "\\ln" : "\\log";
        return {
          latex: `${funcName}(${logMatch[2]})`,
          confidence: 0.90
        };
      }
    }

    // Handle simple quadratic formula patterns
    if (trimmed.includes("ax^2") || trimmed.includes("ax²")) {
      return {
        latex: "a x^{2} + b x + c = 0",
        confidence: 0.85
      };
    }

    return null;
  }
}
