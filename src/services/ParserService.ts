/**
 * ParserService.ts — Enterprise Layered Parsing Pipeline Service
 * Implements a service-oriented parser encapsulating the stages of:
 * Normalization ➔ Tokenization ➔ AST Generation ➔ Repair ➔ Validation ➔ Rendering.
 * Integrates Web Worker offloading via parserScheduler.
 */

import { parseMathExpression, ParseResult } from "../content/parser/fallback-chain";
import { normalizeExpression } from "../content/parser/normalizer";
import { tokenize, Token } from "../content/parser/tokenizer";
import { parseTokens, ASTNode } from "../content/parser/ast";
import { repairLatex } from "../content/parser/repair";
import { EquationValidator, ValidationResult } from "./EquationValidator";
import { parserScheduler } from "../content/parser/parser-worker";
import katex from "katex";
import { logger } from "../common/logger";

export class ParserService {
  /**
   * Orchestrates the complete layered parsing pipeline asynchronously.
   * Leverages Web Worker scheduling for heavy parsing workloads.
   */
  public async parse(input: string): Promise<ParseResult> {
    return parserScheduler.parseAsync(input);
  }

  /**
   * Orchestrates the complete layered parsing pipeline synchronously.
   */
  public parseSync(input: string): ParseResult {
    return parseMathExpression(input);
  }

  /**
   * Layer 1: Normalization
   * Trims invisible characters, maps unicode superscripts, balances brackets, corrects OCR errors.
   */
  public normalize(input: string): string {
    return normalizeExpression(input);
  }

  /**
   * Layer 2: Tokenization
   * Lexically analyzes algebraic strings into symbolic tokens.
   */
  public tokenize(input: string): Token[] {
    const normalized = this.normalize(input);
    return tokenize(normalized);
  }

  /**
   * Layer 3: AST Generation
   * Builds an Abstract Syntax Tree representing mathematical logic.
   */
  public generateAST(tokens: Token[]): ASTNode {
    return parseTokens(tokens);
  }

  /**
   * Layer 4: Repair
   * Resolves OCR corruptions, brackets, missing braces, fractions, and root elements.
   */
  public repair(latex: string): string {
    return repairLatex(latex);
  }

  /**
   * Layer 5: Validation
   * Evaluates formulas for syntax compliance and KaTeX compatibility.
   */
  public validate(latex: string): ValidationResult {
    return EquationValidator.validate(latex);
  }

  /**
   * Layer 6: Rendering
   * Compiles LaTeX string into clean HTML layout.
   */
  public renderToHTML(latex: string): string {
    if (!latex) return "";
    try {
      return katex.renderToString(latex, {
        throwOnError: false,
        displayMode: false
      });
    } catch (err: any) {
      logger.error("PARSER_SERVICE", `Failed to render LaTeX: ${latex}`, err?.message);
      return `<span class="katex-error">${latex}</span>`;
    }
  }
}

export const parserService = new ParserService();
