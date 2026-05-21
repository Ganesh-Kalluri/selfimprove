/**
 * EquationValidator.ts — Enterprise-Grade Mathematical Equation Validator
 * Validates nested formulas, brackets matching, adjacent operator syntax, and pre-evaluates
 * KaTeX/MathJax rendering compatibility.
 */

import katex from "katex";
import { logger } from "../common/logger";

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  reconstructed?: string;
}

export class EquationValidator {
  /**
   * Main entry point to validate mathematical and symbol equations.
   */
  public static validate(latex: string): ValidationResult {
    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: []
    };

    if (!latex || latex.trim() === "") {
      return result;
    }

    // 1. Check brackets/braces structure
    this.validateBrackets(latex, result);

    // 2. Check mathematical syntax (adjacent invalid operators)
    this.validateOperators(latex, result);

    // 3. Precheck KaTeX compatibility
    this.validateKaTexCompatibility(latex, result);

    result.isValid = result.errors.length === 0;
    return result;
  }

  /**
   * Validates brackets and brace nesting (parentheses, square brackets, curly braces).
   * Also verifies \left and \right delimiter pairings.
   */
  private static validateBrackets(latex: string, result: ValidationResult): void {
    const stack: Array<{ char: string; index: number }> = [];
    const leftRightStack: Array<{ type: string; index: number }> = [];

    // Pairs definition
    const pairs: Record<string, string> = {
      ")": "(",
      "]": "[",
      "}": "{"
    };

    // Scan the string character by character
    for (let i = 0; i < latex.length; i++) {
      const char = latex[i];

      // Standard bracket parsing
      if (char === "(" || char === "[" || (char === "{" && (i === 0 || latex[i - 1] !== "\\"))) {
        stack.push({ char, index: i });
      } else if (char === ")" || char === "]" || (char === "}" && (i === 0 || latex[i - 1] !== "\\"))) {
        const matchingLeft = pairs[char];
        if (stack.length === 0) {
          result.errors.push(`Unmatched closing delimiter '${char}' at index ${i}`);
        } else {
          const top = stack.pop();
          if (top?.char !== matchingLeft) {
            result.errors.push(
              `Mismatched delimiters: opened '${top?.char}' at ${top?.index} but closed '${char}' at ${i}`
            );
          }
        }
      }

      // Check left/right pairing commands e.g. \left( and \right)
      if (latex.substring(i, i + 5) === "\\left") {
        leftRightStack.push({ type: "left", index: i });
      } else if (latex.substring(i, i + 6) === "\\right") {
        if (leftRightStack.length === 0) {
          result.errors.push(`Dangling '\\right' command without corresponding '\\left' near index ${i}`);
        } else {
          leftRightStack.pop();
        }
      }
    }

    // Remaining items in stacks indicate unmatched opening delimiters
    while (stack.length > 0) {
      const open = stack.pop();
      result.errors.push(`Unmatched opening delimiter '${open?.char}' at index ${open?.index}`);
    }

    while (leftRightStack.length > 0) {
      const openLeft = leftRightStack.pop();
      result.errors.push(`Dangling '\\left' command without corresponding '\\right' near index ${openLeft?.index}`);
    }
  }

  /**
   * Validates operators for syntax issues like adjacent duplicate operators or empty structures.
   */
  private static validateOperators(latex: string, result: ValidationResult): void {
    // 1. Double operators check (excluding valid combinations like ++ or -- in scripting, or relational compounds)
    // In standard math LaTeX, adjacent operators like * / or ^ ^ are illegal.
    const illegalDoubleOperators = /([\+\-\*\/=<>])\s*([\*\/=<>^])/;
    const matchDouble = latex.match(illegalDoubleOperators);
    if (matchDouble) {
      result.errors.push(`Illegal adjacent math operators '${matchDouble[0]}'`);
    }

    // 2. Hanging operator check at start/end (except signs like + or -)
    const trailingOperator = /[\*\/=<>^]\s*$/;
    if (trailingOperator.test(latex.trim())) {
      result.errors.push("Equation has invalid dangling trailing operator");
    }

    // 3. Double exponent check e.g. x^^2 or x_2^3^4
    const doubleExponent = /\^[^^]*\^/;
    if (doubleExponent.test(latex)) {
      result.errors.push("Multiple consecutive exponents detected ('^')");
    }

    const doubleSubscript = /_[^_]*_/;
    if (doubleSubscript.test(latex)) {
      result.errors.push("Multiple consecutive subscripts detected ('_')");
    }
  }

  /**
   * Validates compiling in KaTeX to prevent layout paint errors.
   */
  private static validateKaTexCompatibility(latex: string, result: ValidationResult): void {
    try {
      katex.renderToString(latex, { throwOnError: true });
    } catch (err: any) {
      const msg = err.message || String(err);
      result.errors.push(`KaTeX compatibility error: ${msg}`);
      
      // Attempt generic healing suggestion
      if (msg.includes("Undefined control sequence")) {
        result.warnings.push("Contains undefined LaTeX macros or control sequences");
      }
    }
  }
}
