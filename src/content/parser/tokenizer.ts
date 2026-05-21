/**
 * tokenizer.ts — Mathematical Tokenizer
 * Performs lexical analysis on mathematical and physics expressions.
 */

import { UNIVERSAL_SYMBOL_REGISTRY, MATH_FUNCTIONS } from "./registry";

export type TokenType =
  | "NUMBER"
  | "IDENTIFIER"
  | "OPERATOR"
  | "SYMBOL"
  | "FUNCTION"
  | "BRACKET"
  | "WHITESPACE"
  | "MATRIX_DELIM"
  | "COMMA"
  | "EOF"
  | "OTHER";

export interface Token {
  type: TokenType;
  value: string;
  tex?: string;
  index: number;
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const char = input[i];

    // 1. Whitespace
    if (/\s/.test(char)) {
      let val = char;
      const start = i;
      i++;
      while (i < len && /\s/.test(input[i])) {
        val += input[i];
        i++;
      }
      tokens.push({ type: "WHITESPACE", value: val, index: start });
      continue;
    }

    // 2. Brackets
    if (/[()\[\]{}]/.test(char)) {
      tokens.push({ type: "BRACKET", value: char, index: i });
      i++;
      continue;
    }

    // 3. Matrix delimiters & Separators
    if (char === "&") {
      tokens.push({ type: "MATRIX_DELIM", value: char, index: i });
      i++;
      continue;
    }
    if (char === ",") {
      tokens.push({ type: "COMMA", value: char, index: i });
      i++;
      continue;
    }

    // Double backslash for matrix row separator
    if (char === "\\" && i + 1 < len && input[i + 1] === "\\") {
      tokens.push({ type: "MATRIX_DELIM", value: "\\\\", index: i });
      i += 2;
      continue;
    }

    // Single backslash followed by letters (e.g. \theta)
    if (char === "\\") {
      let nextI = i + 1;
      while (nextI < len && /[a-zA-Z]/.test(input[nextI])) {
        nextI++;
      }
      if (nextI > i + 1) {
        const fullCommand = input.slice(i, nextI); // e.g. "\theta"
        const commandName = input.slice(i + 1, nextI); // e.g. "theta"
        if (MATH_FUNCTIONS.has(commandName.toLowerCase())) {
          tokens.push({ type: "FUNCTION", value: commandName, index: i });
        } else {
          tokens.push({ type: "SYMBOL", value: fullCommand, tex: fullCommand, index: i });
        }
        i = nextI;
        continue;
      }
    }

    // 4. Universal Registry Symbols (Greek, operators, arrows)
    // Check if the current character (or surrogate pair) is in the registry
    let matchedSymbol = false;
    // We check longer substrings first if any exist (e.g. multi-character symbols in registry)
    const maxSymbolLen = 4;
    for (let sl = Math.min(maxSymbolLen, len - i); sl >= 1; sl--) {
      const sub = input.slice(i, i + sl);
      if (UNIVERSAL_SYMBOL_REGISTRY[sub]) {
        tokens.push({
          type: "SYMBOL",
          value: sub,
          tex: UNIVERSAL_SYMBOL_REGISTRY[sub].tex,
          index: i
        });
        i += sl;
        matchedSymbol = true;
        break;
      }
    }
    if (matchedSymbol) continue;

    // 5. Numbers (including decimals)
    if (/[0-9]/.test(char)) {
      let val = char;
      const start = i;
      i++;
      while (i < len && /[0-9]/.test(input[i])) {
        val += input[i];
        i++;
      }
      if (i < len && input[i] === "." && i + 1 < len && /[0-9]/.test(input[i + 1])) {
        val += ".";
        i++;
        while (i < len && /[0-9]/.test(input[i])) {
          val += input[i];
          i++;
        }
      }
      tokens.push({ type: "NUMBER", value: val, index: start });
      continue;
    }

    // 6. Functions and Identifiers (Alphabetical)
    if (/[a-zA-Z]/.test(char)) {
      let val = char;
      const start = i;
      i++;
      while (i < len && /[a-zA-Z0-9]/.test(input[i])) {
        val += input[i];
        i++;
      }

      // Check if it's a known function like sin, cos, ln, etc.
      if (MATH_FUNCTIONS.has(val.toLowerCase())) {
        tokens.push({ type: "FUNCTION", value: val, index: start });
      } else {
        tokens.push({ type: "IDENTIFIER", value: val, index: start });
      }
      continue;
    }

    // 7. Operators
    if (/[+\-*/=<>~≈≡∝±∓·^_!|]/.test(char)) {
      tokens.push({ type: "OPERATOR", value: char, index: i });
      i++;
      continue;
    }

    // 8. Fallback
    tokens.push({ type: "OTHER", value: char, index: i });
    i++;
  }

  tokens.push({ type: "EOF", value: "", index: i });
  return tokens;
}
