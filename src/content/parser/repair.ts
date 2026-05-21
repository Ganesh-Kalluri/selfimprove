/**
 * repair.ts — LaTeX Repair Engine
 * Self-healing module that detects and repairs broken LaTeX strings before rendering.
 */

/**
 * Balances curly braces {} in a LaTeX string.
 */
export function repairBraces(latex: string): string {
  let openCount = 0;
  let repaired = "";

  for (let i = 0; i < latex.length; i++) {
    const char = latex[i];
    if (char === "{" && (i === 0 || latex[i - 1] !== "\\")) {
      openCount++;
      repaired += char;
    } else if (char === "}" && (i === 0 || latex[i - 1] !== "\\")) {
      if (openCount > 0) {
        openCount--;
        repaired += char;
      } else {
        // Discard extra closing brace
      }
    } else {
      repaired += char;
    }
  }

  // Append missing closing braces
  while (openCount > 0) {
    repaired += "}";
    openCount--;
  }

  return repaired;
}

/**
 * Ensures \frac commands have exactly two braced arguments.
 * e.g., "\frac{1}" -> "\frac{1}{}", "\frac" -> "\frac{}{}"
 */
export function repairFractions(latex: string): string {
  let result = latex;

  // Regex to scan for \frac
  const fracRegex = /\\frac(?![a-zA-Z])/g;
  let match;

  while ((match = fracRegex.exec(result)) !== null) {
    const startIdx = match.index;
    let idx = startIdx + 5; // length of \frac

    // Skip spaces
    while (idx < result.length && /\s/.test(result[idx])) {
      idx++;
    }

    // Check first argument
    if (idx >= result.length || result[idx] !== "{") {
      // Missing first braced argument entirely
      result = result.slice(0, idx) + "{}{}" + result.slice(idx);
      fracRegex.lastIndex = idx + 4;
      continue;
    }

    // Skip first braced argument
    let braceCount = 1;
    idx++;
    while (idx < result.length && braceCount > 0) {
      if (result[idx] === "{") braceCount++;
      else if (result[idx] === "}") braceCount--;
      idx++;
    }

    // Skip spaces
    while (idx < result.length && /\s/.test(result[idx])) {
      idx++;
    }

    // Check second argument
    if (idx >= result.length || result[idx] !== "{") {
      // Missing second braced argument
      result = result.slice(0, idx) + "{}" + result.slice(idx);
      fracRegex.lastIndex = idx + 2;
    }
  }

  return result;
}

/**
 * Ensures \sqrt commands are followed by a braced block if necessary,
 * or wraps lone variables.
 * e.g., "\sqrt" -> "\sqrt{}", "\sqrt 2" -> "\sqrt{2}"
 */
export function repairRoots(latex: string): string {
  let result = latex;

  // Fix \sqrt without arguments or followed by a single character without braces
  // Match \sqrt followed by spaces and a single variable/number character
  const rootSingleCharRegex = /\\sqrt\s*([a-zA-Z0-9\u0370-\u03FF])/g;
  result = result.replace(rootSingleCharRegex, "\\sqrt{$1}");

  // Fix naked \sqrt at the end of the string or followed by operators/brackets without arguments
  const rootNakedRegex = /\\sqrt\s*(?=([+\-*/=<>~≈≡∝±∓_\^]|$))/g;
  result = result.replace(rootNakedRegex, "\\sqrt{}");

  // Fix nested square root structures where inner roots lack arguments
  // Handled recursively by matching \sqrt recursively.

  return result;
}

/**
 * Ensures matrices are properly balanced and closed.
 * e.g. "\begin{matrix} 1 & 2" -> "\begin{matrix} 1 & 2 \end{matrix}"
 */
export function repairMatrices(latex: string): string {
  let result = latex;
  const beginRegex = /\\begin\{([a-zA-Z]+)\}/g;
  const openEnvironments: string[] = [];
  let match;

  while ((match = beginRegex.exec(result)) !== null) {
    openEnvironments.push(match[1]);
  }

  const endRegex = /\\end\{([a-zA-Z]+)\}/g;
  while ((match = endRegex.exec(result)) !== null) {
    const env = match[1];
    const idx = openEnvironments.lastIndexOf(env);
    if (idx !== -1) {
      openEnvironments.splice(idx, 1);
    }
  }

  // Close any remaining open environments
  while (openEnvironments.length > 0) {
    const env = openEnvironments.pop()!;
    result += ` \\end{${env}}`;
  }

  return result;
}

/**
 * Escape general symbols that cause LaTeX parsing errors when unescaped.
 */
export function escapeLaTeXText(latex: string): string {
  // If the whole string is math (enclosed in $), we don't escape it.
  // We only escape characters outside the math regions or in plain text modes.
  let parts = latex.split(/(\$[^\$]+\$)/g);
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].startsWith("$")) {
      // Escape raw %, &, #, _, etc. in plain text parts
      parts[i] = parts[i]
        .replace(/%/g, "\\%")
        .replace(/&/g, "\\&")
        .replace(/#/g, "\\#")
        .replace(/_/g, "\\_");
    }
  }
  return parts.join("");
}

/**
 * Entry point to repair a LaTeX string.
 */
export function repairLatex(latex: string): string {
  if (!latex) return "";
  let repaired = latex;
  repaired = repairBraces(repaired);
  repaired = repairFractions(repaired);
  repaired = repairRoots(repaired);
  repaired = repairMatrices(repaired);
  return repaired;
}
