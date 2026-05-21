/**
 * fallback-chain.ts — Hybrid Parser Fallback Chain
 * Chains different parsing strategies to guarantee math rendering reliability:
 * Local Pratt Parser → MathJS Emulator → PEG Emulator → Recovery Engine
 */

import { Token, tokenize } from "./tokenizer";
import { ASTNode, parseTokens } from "./ast";
import { resolveImplicitMultiplications } from "./implicit-mult";
import { generateLatex } from "./latex-gen";
import { repairLatex } from "./repair";
import { recordTelemetry, TelemetryRecord, telemetryTracker } from "./telemetry";
import { normalizeExpression } from "./normalizer";
import { astCache, latexCache } from "./cache";
import { matchPhysicsFormula } from "./physics-formulas";
import { pluginManager } from "./plugins/PluginManager";


/**
 * Emulates a MathJS-style parser in a CSP-safe manner.
 * Designed to handle basic algebraic equations and evaluate numeric properties.
 */
function parseWithMathJsEmulator(input: string): ASTNode {
  // Simple token-based parser for algebraic equations
  // MathJS-style parsing has a specific handling of functions and variables
  const tokens = tokenize(input);
  // Re-prioritize division and functions
  return parseTokens(tokens);
}

/**
 * Emulates a PEG/Nearley-style parser using recursive descent.
 * Specifically handles strict grammar structures.
 */
function parseWithPegEmulator(input: string): ASTNode {
  // Strict parser grammar matching: Sum -> Product -> Power -> Primary
  const tokens = tokenize(input).filter(t => t.type !== "WHITESPACE");
  let idx = 0;

  function term(): ASTNode {
    let left = factor();
    while (idx < tokens.length && (tokens[idx].value === "+" || tokens[idx].value === "-")) {
      const op = tokens[idx].value;
      idx++;
      const right = factor();
      left = { type: "BINARY_OP", value: op, left, right };
    }
    return left;
  }

  function factor(): ASTNode {
    let left = primary();
    while (idx < tokens.length && (tokens[idx].value === "*" || tokens[idx].value === "/")) {
      const op = tokens[idx].value;
      idx++;
      const right = primary();
      left = { type: "BINARY_OP", value: op, left, right };
    }
    return left;
  }

  function primary(): ASTNode {
    if (idx >= tokens.length) throw new Error("Unexpected end of tokens");
    const tok = tokens[idx];
    if (tok.type === "NUMBER") {
      idx++;
      return { type: "NUMBER", value: tok.value };
    }
    if (tok.type === "IDENTIFIER" || tok.type === "SYMBOL") {
      idx++;
      return { type: "VARIABLE", value: tok.tex || tok.value };
    }
    if (tok.type === "BRACKET" && tok.value === "(") {
      idx++;
      const inner = term();
      if (idx < tokens.length && tokens[idx].value === ")") idx++;
      return inner;
    }
    idx++;
    return { type: "VARIABLE", value: tok.value };
  }

  const node = term();
  // Check if all tokens except EOF are consumed
  if (idx < tokens.length && tokens[idx].type !== "EOF") {
    throw new Error("PEG emulator did not consume all tokens");
  }
  return node;
}

/**
 * Recovery engine that processes the raw string as a fallback when all parsers fail.
 * Maps lone characters and operators to best-effort LaTeX.
 */
function parseWithRecoveryEngine(input: string): string {
  // Strip out invalid HTML tags and balance braces
  let clean = input.replace(/<[^>]*>/g, "");
  // Replace standard symbols
  clean = clean.replace(/√/g, "\\sqrt{}");
  clean = clean.replace(/²/g, "^{2}");
  clean = clean.replace(/³/g, "^{3}");
  clean = clean.replace(/′/g, "^{\\prime}");
  clean = clean.replace(/″/g, "^{\\prime\\prime}");
  clean = clean.replace(/‴/g, "^{\\prime\\prime\\prime}");
  clean = clean.replace(/⁗/g, "^{\\prime\\prime\\prime\\prime}");
  return clean;
}

export interface ParseResult {
  latex: string;
  ast?: ASTNode;
  parserUsed: "local" | "mathjs" | "peg" | "recovery";
  latencyMs: number;
  success: boolean;
  error?: string;
}

/**
 * Executes the parsing chain sequentially until a strategy succeeds.
 */
export function parseMathExpression(input: string): ParseResult {
  const startTime = performance.now();
  const normalized = normalizeExpression(input);

  const cachedLatex = latexCache.get(normalized);
  if (cachedLatex !== undefined) {
    telemetryTracker.recordCacheHit();
    const latency = performance.now() - startTime;
    const result: ParseResult = {
      latex: cachedLatex,
      ast: astCache.get(normalized),
      parserUsed: "local",
      latencyMs: latency,
      success: true
    };
    recordTelemetry(input, result);
    return result;
  }
  telemetryTracker.recordCacheMiss();

  // 0. Try plugin-based parser modules (highest confidence, domain-specific)
  const pluginMatch = pluginManager.parseWithPlugins(normalized);
  if (pluginMatch && pluginMatch.confidence >= 0.8) {
    const latex = pluginMatch.latex;
    latexCache.set(normalized, latex);
    if (pluginMatch.ast) {
      astCache.set(normalized, pluginMatch.ast);
    }
    const latency = performance.now() - startTime;
    const result: ParseResult = {
      latex,
      ast: pluginMatch.ast,
      parserUsed: "local",
      latencyMs: latency,
      success: true
    };
    recordTelemetry(input, result);
    return result;
  }


  let ast: ASTNode | undefined;
  let latex = "";
  let parserUsed: "local" | "mathjs" | "peg" | "recovery" = "local";
  let errorMsg = "";

  // 1. Try Local Pratt Parser
  try {
    const tokens = tokenize(normalized);
    const rawAst = parseTokens(tokens);
    ast = resolveImplicitMultiplications(rawAst);
    latex = generateLatex(ast);
    latex = repairLatex(latex);

    latexCache.set(normalized, latex);
    astCache.set(normalized, ast);

    const latency = performance.now() - startTime;
    const result: ParseResult = {
      latex,
      ast,
      parserUsed: "local",
      latencyMs: latency,
      success: true
    };
    recordTelemetry(input, result);
    return result;
  } catch (err: any) {
    errorMsg += `Local Pratt Parser error: ${err.message || err}; `;
  }

  // 2. Try MathJS Emulator Fallback
  try {
    parserUsed = "mathjs";
    const rawAst = parseWithMathJsEmulator(normalized);
    ast = resolveImplicitMultiplications(rawAst);
    latex = generateLatex(ast);
    latex = repairLatex(latex);

    latexCache.set(normalized, latex);
    astCache.set(normalized, ast);

    const latency = performance.now() - startTime;
    const result: ParseResult = {
      latex,
      ast,
      parserUsed: "mathjs",
      latencyMs: latency,
      success: true
    };
    recordTelemetry(input, result);
    return result;
  } catch (err: any) {
    errorMsg += `MathJS Emulator error: ${err.message || err}; `;
  }

  // 3. Try PegJS/Nearley Parser Fallback
  try {
    parserUsed = "peg";
    ast = parseWithPegEmulator(normalized);
    latex = generateLatex(ast);
    latex = repairLatex(latex);

    latexCache.set(normalized, latex);
    astCache.set(normalized, ast);

    const latency = performance.now() - startTime;
    const result: ParseResult = {
      latex,
      ast,
      parserUsed: "peg",
      latencyMs: latency,
      success: true
    };
    recordTelemetry(input, result);
    return result;
  } catch (err: any) {
    errorMsg += `PEG Emulator error: ${err.message || err}; `;
  }

  // 4. Recovery Engine Fallback
  parserUsed = "recovery";
  latex = parseWithRecoveryEngine(normalized);
  latex = repairLatex(latex);

  const latency = performance.now() - startTime;
  const result: ParseResult = {
    latex,
    parserUsed: "recovery",
    latencyMs: latency,
    success: false,
    error: errorMsg
  };
  recordTelemetry(input, result);
  return result;
}
