/**
 * normalizer.ts — OCR Clean & Normalizer Module
 * Normalizes text, cleans OCR glitches, balances brackets, and fixes superscripts/subscripts.
 */

export const SUPER_MAP: { [key: string]: string } = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁺": "+", "⁻": "-", "⁼": "=", "⁽": "(", "⁾": ")", "ˀ": "?"
};

export const SUB_MAP: { [key: string]: string } = {
  "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
  "₊": "+", "₋": "-", "₌": "=", "₍": "(", "₎": ")"
};

/**
 * Strips zero-width and other invisible control characters.
 */
export function removeInvisibleChars(text: string): string {
  if (!text) return "";
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // Zero-width spaces & BOM
    .replace(/[\u2060-\u206F]/g, "")      // Invisible operators / control characters
    .trim();
}

/**
 * Maps Unicode superscripts and subscripts to their standard LaTeX representation bases.
 * e.g., "x²" -> "x^{2}", "y₃" -> "y_{3}"
 */
export function repairSuperSubScripts(text: string): string {
  let result = text;

  // Pattern matching: any word/number character, Greek character, or brackets followed by superscript symbols
  // Support multiple consecutive superscript characters
  const superRegex = /([a-zA-Z0-9\u0370-\u03FF()\[\]{}]+)([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ˀ]+)/gu;
  result = result.replace(superRegex, (_, base, supStr) => {
    let mappedSup = "";
    for (const char of supStr) {
      mappedSup += SUPER_MAP[char] || char;
    }
    return `${base}^{${mappedSup}}`;
  });

  // Subscript pattern matching
  const subRegex = /([a-zA-Z0-9\u0370-\u03FF()\[\]{}]+)([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+)/gu;
  result = result.replace(subRegex, (_, base, subStr) => {
    let mappedSub = "";
    for (const char of subStr) {
      mappedSub += SUB_MAP[char] || char;
    }
    return `${base}_{${mappedSub}}`;
  });

  return result;
}

/**
 * Ensures brackets (parentheses, square brackets, curly braces) are balanced.
 * Automatically appends missing closing brackets at the end of the text.
 */
export function balanceBrackets(text: string): string {
  const stack: string[] = [];
  const pairs: { [key: string]: string } = {
    "(": ")",
    "[": "]",
    "{": "}"
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (pairs[char]) {
      stack.push(char);
    } else if (char === ")" || char === "]" || char === "}") {
      if (stack.length > 0 && pairs[stack[stack.length - 1]] === char) {
        stack.pop();
      } else {
        // Discard unmatched closing bracket to maintain balance
        text = text.substring(0, i) + text.substring(i + 1);
        i--;
      }
    }
  }

  // Close any open brackets
  let closing = "";
  while (stack.length > 0) {
    const open = stack.pop()!;
    closing += pairs[open];
  }

  return text + closing;
}

/**
 * Performs OCR specific fixes for math expressions.
 */
export function correctOcrCorruptions(text: string): string {
  let cleaned = text;

  // Normalize en-dash and em-dash to standard hyphens
  cleaned = cleaned.replace(/[\u2013\u2014–—]/g, "-");

  // 1. Fix '1o' -> '10' when 'o' or 'O' is adjacent to numbers and shouldn't be a letter
  cleaned = cleaned.replace(/([0-9])o\b/g, "$10");
  cleaned = cleaned.replace(/\bo([0-9])/g, "0$1");

  // 2. Fix 'lI' -> '1' when surrounding characters indicate a number
  // e.g. "2l" -> "21", "l9" -> "19", "I0" -> "10"
  cleaned = cleaned.replace(/([0-9])l\b/g, "$11");
  cleaned = cleaned.replace(/\bl([0-9])/g, "1$1");
  cleaned = cleaned.replace(/([0-9])I\b/g, "$11");
  cleaned = cleaned.replace(/\bI([0-9])/g, "1$1");

  // 3. Fix superscript carrot replacements: e.g. "x^ 2" -> "x^2", "v^" -> "v^2" (common speed-squared typo)
  cleaned = cleaned.replace(/\^+\s*([0-9a-zA-Z]+)/g, "^$1");
  cleaned = cleaned.replace(/\b([a-zA-Z])\^$/g, "$1^2");

  // 4. Fix square root syntax issues: e.g. "/2" or "v2" when meant to be "√2" (we'll capture that in parser, but here we can clean up spaces)
  cleaned = cleaned.replace(/√\s+/g, "√");

  return cleaned;
}

/**
 * Pipeline entry point for normalizing a raw mathematical string.
 */
export function normalizeExpression(text: string): string {
  if (!text) return "";
  let current = text;
  current = removeInvisibleChars(current);
  current = correctOcrCorruptions(current);
  current = repairSuperSubScripts(current);
  current = balanceBrackets(current);
  return current;
}
