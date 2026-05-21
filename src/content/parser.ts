/**
 * parser.ts — Modular HTML, MathML, KaTeX, and MathJax parser
 * Converts webpage elements, options, math expressions, and tables into clean LaTeX & Markdown formulas.
 */

import { parseMathExpression } from "./parser/fallback-chain";

export const MATH_PHYSICS_SYMBOL_MAP: { [key: string]: string } = {
  // Lowercase Greek
  "α": "\\alpha",
  "β": "\\beta",
  "γ": "\\gamma",
  "δ": "\\delta",
  "ε": "\\epsilon",
  "ζ": "\\zeta",
  "η": "\\eta",
  "θ": "\\theta",
  "ι": "\\iota",
  "κ": "\\kappa",
  "λ": "\\lambda",
  "μ": "\\mu",
  "ν": "\\nu",
  "ξ": "\\xi",
  "ο": "o",
  "π": "\\pi",
  "ρ": "\\rho",
  "σ": "\\sigma",
  "τ": "\\tau",
  "υ": "\\upsilon",
  "φ": "\\phi",
  "χ": "\\chi",
  "ψ": "\\psi",
  "ω": "\\omega",
  "ϕ": "\\phi",
  "ϵ": "\\epsilon",
  "ϑ": "\\vartheta",
  "ϖ": "\\varpi",
  "ϱ": "\\varrho",
  "ς": "\\varsigma",
  "varphi": "\\varphi",
  "vartheta": "\\vartheta",
  "varpi": "\\varpi",
  "varrho": "\\varrho",
  "varsigma": "\\varsigma",
  "varpsi": "\\varpsi",
  
  // Uppercase Greek
  "Γ": "\\Gamma",
  "Δ": "\\Delta",
  "Θ": "\\Theta",
  "Λ": "\\Lambda",
  "Ξ": "\\Xi",
  "Π": "\\Pi",
  "Σ": "\\Sigma",
  "Υ": "\\Upsilon",
  "Φ": "\\Phi",
  "Ψ": "\\Psi",
  "Ω": "\\Omega",
  "Α": "A",
  "Β": "B",
  "Ε": "E",
  "Ζ": "Z",
  "Η": "H",
  "Ι": "I",
  "Κ": "K",
  "Μ": "M",
  "Ν": "N",
  "Ο": "O",
  "Ρ": "R",
  "Τ": "T",
  "Χ": "X",

  // Physics / Math Constants & Units
  "ℏ": "\\hbar",
  "ell": "\\ell",
  "ℓ": "\\ell",
  "℘": "\\wp",
  "ℜ": "\\Re",
  "ℑ": "\\Im",
  "ℵ": "\\aleph",
  "℧": "\\mho",
  "ℳ": "\\mho",
  "Å": "\\text{\\AA}",
  "Å": "\\text{\\AA}",
  "°": "^\\circ",
  "℃": "^\\circ\\text{C}",
  "℉": "^\\circ\\text{F}",
  "Ω": "\\Omega",
  "K": "K",
  "ℱ": "\\mathcal{F}",
  "ℒ": "\\mathcal{L}",

  // Operators / Relations
  "∝": "\\propto",
  "≈": "\\approx",
  "≡": "\\equiv",
  "≠": "\\ne",
  "≤": "\\le",
  "≥": "\\ge",
  "×": "\\times",
  "÷": "\\div",
  "±": "\\pm",
  "∓": "\\mp",
  "·": "\\cdot",
  "→": "\\rightarrow",
  "←": "\\leftarrow",
  "↔": "\\leftrightarrow",
  "⇒": "\\Rightarrow",
  "⇐": "\\Leftarrow",
  "⇔": "\\Leftrightarrow",
  "–": "-",
  "—": "-",
  "∞": "\\infty",
  "∂": "\\partial",
  "∇": "\\nabla",
  "∴": "\\therefore",
  "∵": "\\because",
  "∠": "\\angle",
  "△": "\\triangle",
  "⊥": "\\perp",
  "∥": "\\parallel",
  "∦": "\\nparallel",
  "∑": "\\sum",
  "∏": "\\prod",
  "∫": "\\int",
  "∬": "\\iint",
  "∭": "\\iiint",
  "∮": "\\oint",
  "⋃": "\\bigcup",
  "⋂": "\\bigcap",
  "√": "\\sqrt",
  "∼": "\\sim",
  "∽": "\\sim",
  "≃": "\\simeq",
  "≅": "\\cong",
  "≪": "\\ll",
  "≫": "\\gg",
  "≮": "\\nless",
  "≯": "\\ngtr",
  "≰": "\\nleq",
  "≱": "\\ngeq",
  "≔": "\\coloneqq",
  "≕": "\\eqqcolon",
  "∗": "\\ast",
  "∘": "\\circ",
  
  // Set operators & Quantifiers (Unicode & names)
  "∈": "\\in",
  "∉": "\\notin",
  "∩": "\\cap",
  "∪": "\\cup",
  "⊂": "\\subset",
  "⊃": "\\supset",
  "⊆": "\\subseteq",
  "⊇": "\\supseteq",
  "⊄": "\\nsubset",
  "⊅": "\\nsupset",
  "⊈": "\\nsubseteq",
  "⊉": "\\nsupseteq",
  "∅": "\\emptyset",
  "∀": "\\forall",
  "∃": "\\exists",
  "∄": "\\nexists",
  "⊕": "\\oplus",
  "⊖": "\\ominus",
  "⊗": "\\otimes",
  "⊙": "\\odot",
  "⊘": "\\oslash",
  "⊚": "\\circledcirc",
  "⊛": "\\circledast",
  "⊜": "\\circleddash",
  "⊝": "\\circleddash",
  "⊞": "\\boxplus",
  "⊟": "\\boxminus",
  "⊠": "\\boxtimes",
  "⊡": "\\boxdot",
  "⊓": "\\sqcap",
  "⊔": "\\sqcup",
  "⊎": "\\uplus",
  "⊏": "\\sqsubset",
  "⊐": "\\sqsupset",
  "⊑": "\\sqsubseteq",
  "⊒": "\\sqsupseteq",
  "⊢": "\\vdash",
  "⊣": "\\dashv",
  "⊤": "\\top",
  "⊨": "\\vDash",
  "⊩": "\\Vdash",
  "⊬": "\\nvdash",
  "⊭": "\\nvDash",
  "⊮": "\\nVdash",
  "◁": "\\triangleleft",
  "▷": "\\triangleright",
  "⊴": "\\trianglelefteq",
  "⊵": "\\trianglerighteq",
  "⋀": "\\bigwedge",
  "⋁": "\\bigvee",
  "◇": "\\diamond",
  "★": "\\star",
  "☆": "\\star",
  "⋈": "\\bowtie",
  "⋉": "\\ltimes",
  "⋊": "\\rtimes",
  "⋛": "\\ggg",
  "⋚": "\\lll",
  "⋪": "\\ntriangleleft",
  "⋫": "\\ntriangleright",
  "⋬": "\\ntrianglelefteq",
  "⋭": "\\ntrianglerighteq",
  "vdots": "\\vdots",
  "cdots": "\\cdots",
  "ddots": "\\ddots",

  // Extra Logical & Set Symbols
  "∧": "\\land",
  "∨": "\\lor",
  "¬": "\\neg",
  "∯": "\\oiint",
  "∰": "\\oiiint",
  "∖": "\\setminus",
  
  // Arrows
  "↑": "\\uparrow",
  "↓": "\\downarrow",
  "↕": "\\updownarrow",
  "⇑": "\\Uparrow",
  "⇓": "\\Downarrow",
  "⇕": "\\Updownarrow",
  "⇀": "\\rightharpoonup",
  "↼": "\\leftharpoonup",
  "⇌": "\\rightleftharpoons",
  "⇄": "\\rightleftarrows",
  "⇆": "\\leftrightarrows",
  "⇅": "\\updownarrows",
  "⇇": "\\leftleft",
  "⇉": "\\rightright",
  "⇈": "\\upuparrows",
  "⇊": "\\downdownarrows",
  "⇍": "\\nLeftarrow",
  "⇎": "\\nLeftrightarrow",
  "⇏": "\\nRightarrow",
  "↛": "\\nrightarrow",
  "↚": "\\nleftarrow",

  // Primes & Sub/Super variants
  "′": "^{\\prime}",
  "″": "^{\\prime\\prime}",
  "‴": "^{\\prime\\prime\\prime}",
  "⁗": "^{\\prime\\prime\\prime\\prime}",
  "‵": "\\backprime",

  // Blackboard Bold / Number sets
  "𝔸": "\\mathbb{A}",
  "𝔹": "\\mathbb{B}",
  "ℂ": "\\mathbb{C}",
  "𝔻": "\\mathbb{D}",
  "𝔼": "\\mathbb{E}",
  "𝔽": "\\mathbb{F}",
  "𝔾": "\\mathbb{G}",
  "ℍ": "\\mathbb{H}",
  "𝕀": "\\mathbb{I}",
  "𝕁": "\\mathbb{J}",
  "𝕂": "\\mathbb{K}",
  "𝕃": "\\mathbb{L}",
  "𝕄": "\\mathbb{M}",
  "ℕ": "\\mathbb{N}",
  "𝕆": "\\mathbb{O}",
  "ℙ": "\\mathbb{P}",
  "ℚ": "\\mathbb{Q}",
  "ℝ": "\\mathbb{R}",
  "𝕊": "\\mathbb{S}",
  "𝕋": "\\mathbb{T}",
  "𝕌": "\\mathbb{U}",
  "𝕍": "\\mathbb{V}",
  "𝕎": "\\mathbb{W}",
  "𝕏": "\\mathbb{X}",
  "𝕐": "\\mathbb{Y}",
  "ℤ": "\\mathbb{Z}",
  "𝕔": "\\mathbb{c}",
  "𝕕": "\\mathbb{d}",
  "𝕖": "\\mathbb{e}",
  "𝕘": "\\mathbb{g}",
  "𝕚": "\\mathbb{i}",
  "𝕛": "\\mathbb{j}",
  "𝕜": "\\mathbb{k}",
  "𝕞": "\\mathbb{m}",
  "𝕟": "\\mathbb{n}",
  "𝕠": "\\mathbb{o}",
  "𝕡": "\\mathbb{p}",
  "𝕢": "\\mathbb{q}",
  "𝕣": "\\mathbb{r}",
  "𝕤": "\\mathbb{s}",
  "𝕥": "\\mathbb{t}",
  "𝕦": "\\mathbb{u}",
  "𝕧": "\\mathbb{v}",
  "𝕨": "\\mathbb{w}",
  "𝕩": "\\mathbb{x}",
  "𝕪": "\\mathbb{y}",
  "𝕫": "\\mathbb{z}",

  // Roots
  "∛": "\\sqrt[3]{}",
  "∜": "\\sqrt[4]{}",

  // Physics / Geometry / Bullets
  "µ": "\\mu",
  "∡": "\\measuredangle",
  "∢": "\\sphericalangle",
  "▲": "\\triangle",
  "▽": "\\triangledown",
  "▼": "\\triangledown",
  "•": "\\bullet",
  "∙": "\\bullet",
  "●": "\\bullet",
  "○": "\\circ",
  "□": "\\square",
  "◆": "\\diamond",
  "☉": "\\odot",

  // Word versions for MathML
  "subset": "\\subset",
  "supset": "\\supset",
  "subseteq": "\\subseteq",
  "supseteq": "\\supseteq",
  "nsubset": "\\nsubset",
  "nsubseteq": "\\nsubseteq",
  "nsupseteq": "\\nsupseteq",
  "in": "\\in",
  "notin": "\\notin",
  "cap": "\\cap",
  "cup": "\\cup",
  "emptyset": "\\emptyset",
  "forall": "\\forall",
  "exists": "\\exists",
  "nexists": "\\nexists",
  "oplus": "\\oplus",
  "ominus": "\\ominus",
  "otimes": "\\otimes",
  "odot": "\\odot",
  "sqcap": "\\sqcap",
  "sqcup": "\\sqcup",
  "uplus": "\\uplus",
  "sqsubset": "\\sqsubset",
  "sqsupset": "\\sqsupset",
  "sqsubseteq": "\\sqsubseteq",
  "sqsupseteq": "\\sqsupseteq",
  "vdash": "\\vdash",
  "dashv": "\\dashv",
  "top": "\\top",
  "perp": "\\perp",
  "typeof": "\\vDash",
  "Vdash": "\\Vdash",
  "nvdash": "\\nvdash",
  "nvDash": "\\nvDash",
  "nVdash": "\\nVdash",
  "triangleleft": "\\triangleleft",
  "triangleright": "\\triangleright",
  "trianglelefteq": "\\trianglelefteq",
  "trianglerighteq": "\\trianglerighteq",
  "bigwedge": "\\bigwedge",
  "linejoin": "\\bigvee",
  "diamond": "\\diamond",
  "star": "\\star",
  "bowtie": "\\bowtie",
  "ltimes": "\\ltimes",
  "rtimes": "\\rtimes",
  "lll": "\\lll",
  "ggg": "\\ggg",
  "ntriangleleft": "\\ntriangleleft",
  "ntriangleright": "\\ntriangleright",
  "ntrianglelefteq": "\\ntrianglelefteq",
  "ntrianglerighteq": "\\ntrianglerighteq"
};

export const SUPER_MAP: { [key: string]: string } = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁺": "+", "⁻": "-", "⁼": "=", "⁽": "(", "⁾": ")", "ˀ": "?"
};

export const SUB_MAP: { [key: string]: string } = {
  "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
  "₊": "+", "₋": "-", "₌": "=", "₍": "(", "₎": ")"
};

export function normalizePlainTextMath(text: string): string {
  if (!text) return "";

  let result = text;

  // Build character class from all single-character keys of MATH_PHYSICS_SYMBOL_MAP (accounting for surrogate pairs)
  const singleCharKeys = Object.keys(MATH_PHYSICS_SYMBOL_MAP).filter(k => Array.from(k).length === 1);
  const escapedForClass = singleCharKeys.map(k => {
    if (k === '-' || k === ']' || k === '\\' || k === '^') {
      return '\\' + k;
    }
    return k;
  }).join('');

  // Regexes for base + superscript/subscript (Greek letters: \u0370-\u03FF)
  const baseRegex = new RegExp(`([a-zA-Z0-9()\\u0370-\\u03FF${escapedForClass}]+)([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ˀ]+)`, 'gu');
  const subRegex = new RegExp(`([a-zA-Z0-9()\\u0370-\\u03FF${escapedForClass}]+)([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+)`, 'gu');

  // Replace bases with superscripts using the Pratt parser & fallback chain
  result = result.replace(baseRegex, (match, base, sup) => {
    let mappedSup = "";
    for (const char of sup) mappedSup += SUPER_MAP[char] || char;
    let mappedBase = "";
    for (const char of base) mappedBase += MATH_PHYSICS_SYMBOL_MAP[char] || char;
    
    const parsed = parseMathExpression(`${mappedBase}^{${mappedSup}}`);
    return ` $${parsed.latex}$ `;
  });

  // Replace bases with subscripts
  result = result.replace(subRegex, (match, base, sub) => {
    let mappedSub = "";
    for (const char of sub) mappedSub += SUB_MAP[char] || char;
    let mappedBase = "";
    for (const char of base) mappedBase += MATH_PHYSICS_SYMBOL_MAP[char] || char;

    const parsed = parseMathExpression(`${mappedBase}_{${mappedSub}}`);
    return ` $${parsed.latex}$ `;
  });

  // Exclude en-dash and em-dash from lone character wrapping since they are punctuation
  const wrapExcluded = new Set(['–', '—']);
  const singleCharKeysForWrap = singleCharKeys.filter(k => !wrapExcluded.has(k));
  const escapedForWrapClass = singleCharKeysForWrap.map(k => {
    if (k === '-' || k === ']' || k === '\\' || k === '^') {
      return '\\' + k;
    }
    return k;
  }).join('');
  const mathCharsRegex = new RegExp(`[${escapedForWrapClass}]`, 'gu');

  // Replace lone Unicode math/physics symbols with their LaTeX equivalent
  result = result.replace(mathCharsRegex, (match) => {
    const parsed = parseMathExpression(match);
    return parsed.success ? ` $${parsed.latex}$ ` : match;
  });

  // Merge adjacent math blocks: e.g. "$a$ $b$" -> "$a b$"
  let merged = result;
  let prev;
  do {
    prev = merged;
    merged = merged.replace(/\$([^$]+)\$\s*([+\-*/=<>~≈≡∝\s]*)\s*\$([^$]+)\$/g, (m, g1, operator, g2) => {
      const combined = `${g1.trim()} ${operator.trim()} ${g2.trim()}`;
      const parsed = parseMathExpression(combined);
      return `$${parsed.latex}$`;
    });
  } while (merged !== prev);
  result = merged;

  // Clean up excessive whitespace
  result = result.replace(/\s+/g, " ");

  return result;
}

/**
 * Converts a MathML node structure into its corresponding LaTeX string representation.
 */
export function mathmlToLatex(node: Node | null): string {
  if (!node) return "";

  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || "").trim();
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const element = node as Element;
  const tag = element.tagName.toLowerCase();

  if (tag === "math") {
    return Array.from(element.childNodes).map(mathmlToLatex).join("").trim();
  }

  if (
    tag === "mrow" ||
    tag === "mstyle" ||
    tag === "semantics" ||
    tag === "mpadded" ||
    tag === "merror"
  ) {
    return Array.from(element.childNodes).map(mathmlToLatex).join("");
  }

  if (tag === "mi" || tag === "mn" || tag === "mo" || tag === "mtext") {
    let txt = (element.textContent || "").trim();
    if (tag === "mo") {
      const opMap: { [key: string]: string } = {
        "×": " \\times ",
        "÷": " \\div ",
        "±": " \\pm ",
        "∓": " \\mp ",
        "·": " \\cdot ",
        "→": " \\rightarrow ",
        "←": " \\leftarrow ",
        "↔": " \\leftrightarrow ",
        "⇒": " \\Rightarrow ",
        "⇐": " \\Leftarrow ",
        "⇔": " \\Leftrightarrow ",
        "–": " - ",
        "—": " - ",
        "{": "\\{",
        "}": "\\}",
        "≤": " \\le ",
        "≥": " \\ge ",
        ne: " \\ne ",
        "≠": " \\ne ",
        "≈": " \\approx ",
        "≡": " \\equiv ",
        "∞": " \\infty ",
        "∂": " \\partial ",
        "∇": " \\nabla ",
        "∴": " \\therefore ",
        "∵": " \\because ",
        "∠": " \\angle ",
        "△": " \\triangle ",
        "⊥": " \\perp ",
        "∥": " \\parallel ",
        "∑": "\\sum",
        "∏": "\\prod",
        "∫": "\\int",
        "∬": "\\iint",
        "∭": "\\iiint",
        "∮": "\\oint",
        "⋃": "\\bigcup",
        "⋂": "\\bigcap",
      };
      if (opMap[txt]) txt = opMap[txt];
    }
    if (tag === "mi" || tag === "mo") {
      if (MATH_PHYSICS_SYMBOL_MAP[txt]) {
        txt = MATH_PHYSICS_SYMBOL_MAP[txt];
      } else {
        let newTxt = "";
        for (const char of txt) {
          newTxt += MATH_PHYSICS_SYMBOL_MAP[char] ? MATH_PHYSICS_SYMBOL_MAP[char] + " " : char;
        }
        txt = newTxt.trim();
      }
    }
    if (tag === "mtext") {
      return `\\text{${txt}}`;
    }
    return txt;
  }

  if (tag === "mfrac") {
    const num = mathmlToLatex(element.children[0]) || "";
    const den = mathmlToLatex(element.children[1]) || "";
    return `\\frac{${num}}{${den}}`;
  }

  if (tag === "msup") {
    const base = mathmlToLatex(element.children[0]) || "";
    const sup = mathmlToLatex(element.children[1]) || "";
    return `${base}^{${sup}}`;
  }

  if (tag === "msub") {
    const base = mathmlToLatex(element.children[0]) || "";
    const sub = mathmlToLatex(element.children[1]) || "";
    return `${base}_{${sub}}`;
  }

  if (tag === "msubsup") {
    const base = mathmlToLatex(element.children[0]) || "";
    const sub = mathmlToLatex(element.children[1]) || "";
    const sup = mathmlToLatex(element.children[2]) || "";
    return `${base}_{${sub}}^{${sup}}`;
  }

  if (tag === "mover") {
    const base = mathmlToLatex(element.children[0]) || "";
    const over = mathmlToLatex(element.children[1]) || "";
    if (over === "→" || over.includes("rightarrow")) return `\\vec{${base}}`;
    if (over === "¯" || over === "_" || over === "\u0305") return `\\overline{${base}}`;
    if (over === "^" || over === "\u0302") return `\\hat{${base}}`;
    if (over === "~" || over === "\u0303") return `\\tilde{${base}}`;
    if (over === "." || over === "\u0307") return `\\dot{${base}}`;
    if (over === ".." || over === "\u0308") return `\\ddot{${base}}`;
    return `${base}^{${over}}`;
  }

  if (tag === "munder") {
    const base = mathmlToLatex(element.children[0]) || "";
    const under = mathmlToLatex(element.children[1]) || "";
    if (under === "¯" || under === "_" || under === "\u0332") return `\\underline{${base}}`;
    return `${base}_{${under}}`;
  }

  if (tag === "munderover") {
    const base = mathmlToLatex(element.children[0]) || "";
    const under = mathmlToLatex(element.children[1]) || "";
    const over = mathmlToLatex(element.children[2]) || "";
    return `${base}_{${under}}^{${over}}`;
  }

  if (tag === "mtable") {
    const rows = Array.from(element.children).map(mathmlToLatex).join(" \\\\ ");
    return `\\begin{matrix} ${rows} \\end{matrix}`;
  }

  if (tag === "mtr") {
    return Array.from(element.children).map(mathmlToLatex).join(" & ");
  }

  if (tag === "mtd") {
    return Array.from(element.childNodes).map(mathmlToLatex).join("");
  }

  if (tag === "msqrt") {
    const inner = Array.from(element.childNodes).map(mathmlToLatex).join("");
    return `\\sqrt{${inner}}`;
  }

  if (tag === "mroot") {
    const base = mathmlToLatex(element.children[0]) || "";
    const deg = mathmlToLatex(element.children[1]) || "";
    return `\\sqrt[${deg}]{${base}}`;
  }

  if (tag === "mfenced") {
    const open = element.getAttribute("open") || "(";
    const close = element.getAttribute("close") || ")";
    const separators = element.getAttribute("separators") || ",";
    const children = Array.from(element.children);
    const inner = children.map(mathmlToLatex).join(separators);
    return `\\left${open}${inner}\\right${close}`;
  }

  if (tag === "mspace") {
    return " ";
  }

  if (tag === "annotation") {
    if (element.getAttribute("encoding") === "application/x-tex") {
      return (element.textContent || "").trim();
    }
    return "";
  }

  return Array.from(element.childNodes).map(mathmlToLatex).join("");
}

/**
 * High-fidelity HTML parser that converts DOM structures into LaTeX formulas, formatted text blocks,
 * and clean styled tables.
 */
export function htmlToLatex(
  element: Element | null,
  options: { skipOptions?: boolean } = {}
): string {
  if (!element) return "";

  if (element.tagName && element.tagName.toLowerCase() === "table") {
    let tableOut = '<table class="mct-table">\n';
    const rows = Array.from(element.querySelectorAll("tr"));
    for (const row of rows) {
      tableOut += "  <tr>\n";
      const cells = Array.from(row.querySelectorAll("th, td"));
      for (const cell of cells) {
        const isTh = cell.tagName.toLowerCase() === "th";
        const cTag = isTh ? "th" : "td";
        tableOut += `    <${cTag}>${htmlToLatex(cell, options).trim()}</${cTag}>\n`;
      }
      tableOut += "  </tr>\n";
    }
    tableOut += "</table>\n";
    return tableOut;
  }

  let text = walkNodes(element, options);

  // Clean up excessive line breaks created by nested divs
  text = text.replace(/(<br\s*\/?>\s*){3,}/gi, "<br/><br/>");
  text = text.replace(/^\s*(<br\s*\/?>\s*)+/i, "");
  text = text.replace(/\s*(<br\s*\/?>\s*)+$/i, "");

  return autoWrapMath(text.trim());
}

function walkNodes(el: Node, options: { skipOptions?: boolean } = {}): string {
  const children = Array.from(el.childNodes);
  let out = "";
  let i = 0;

  while (i < children.length) {
    const node = children[i];

    // ── Text node ───────────────────────────────────────────────────
    if (node.nodeType === Node.TEXT_NODE) {
      out += normalizePlainTextMath(node.textContent || "");
      i++;
      continue;
    }

    // ── Element node ────────────────────────────────────────────────
    if (node.nodeType !== Node.ELEMENT_NODE) {
      i++;
      continue;
    }

    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();

    // Skip elements computed as hidden
    try {
      const st = window.getComputedStyle(element);
      if (st.display === "none" || st.visibility === "hidden") {
        i++;
        continue;
      }
    } catch (_) {}

    const cls = typeof element.className === "string" ? element.className.toLowerCase() : "";

    // ── 1. KaTeX Math Parsing ─────────────────────────
    if (cls.includes("katex") && !cls.includes("katex-html") && !cls.includes("katex-mathml")) {
      const annotation = element.querySelector('annotation[encoding="application/x-tex"]');
      if (annotation) {
        out += ` $${(annotation.textContent || "").trim()}$ `;
        i++;
        continue; // Skip katex children
      }
      const mathEl = element.querySelector("math");
      if (mathEl) {
        const lat = mathmlToLatex(mathEl);
        if (lat) {
          out += ` $${lat}$ `;
          i++;
          continue;
        }
      }
    }

    if (cls.includes("katex-html") || cls.includes("katex-mathml")) {
      i++;
      continue; // Skip katex layout duplicates
    }

    // ── 2. MathJax Parsing ────────────────────────────
    if (tag === "mjx-container" || cls.includes("mathjax") || tag === "math") {
      const mathEl = tag === "math" ? element : element.querySelector("math");
      if (mathEl && mathEl.getAttribute("alttext")) {
        out += ` $${(mathEl.getAttribute("alttext") || "").trim()}$ `;
        i++;
        continue;
      }

      const script = document.getElementById(element.id.replace("-Frame", ""));
      if (
        script &&
        script.tagName.toLowerCase() === "script" &&
        (script as HTMLScriptElement).type.includes("math/tex")
      ) {
        out += ` $${(script.textContent || "").trim()}$ `;
        i++;
        continue;
      }

      const ann = element.querySelector('annotation[encoding="application/x-tex"]');
      if (ann) {
        out += ` $${(ann.textContent || "").trim()}$ `;
        i++;
        continue;
      }

      if (mathEl) {
        const lat = mathmlToLatex(mathEl);
        if (lat) {
          out += ` $${lat}$ `;
          i++;
          continue;
        }
      }

      if (cls.includes("mathjax_preview") || cls.includes("mathjax") || tag === "mjx-container") {
        i++;
        continue; // Prevent mathjax duplicates
      }
    }

    // MathJax Script tags (Invisible)
    if (
      tag === "script" &&
      (element as HTMLScriptElement).type &&
      (element as HTMLScriptElement).type.includes("math/tex")
    ) {
      out += ` $${(element.textContent || "").trim()}$ `;
      i++;
      continue;
    }

    // ── 3. Fallback Fractions (sup/sub pairs) ────────────────────────
    if (tag === "sup") {
      const nextEl = nextElementNode(children, i + 1);
      if (nextEl && nextEl.el.tagName.toLowerCase() === "sub") {
        const num = leafText(element).trim();
        const den = leafText(nextEl.el).trim();
        out += `\\frac{${num}}{${den}}`;
        i = nextEl.idx + 1;
        continue;
      }
      out += `^{${leafText(element).trim()}}`;
      i++;
      continue;
    }

    if (tag === "sub") {
      const prevEl = prevElementNode(children, i - 1);
      if (prevEl && prevEl.el.tagName.toLowerCase() === "sup") {
        i++;
        continue;
      }
      out += `_{${leafText(element).trim()}}`;
      i++;
      continue;
    }

    // Fallback Fraction container (.frac)
    if (cls.includes("frac") || cls.includes("fraction")) {
      const pair = extractFractionPair(element);
      if (pair) {
        out += `\\frac{${pair[0]}}{${pair[1]}}`;
        i++;
        continue;
      }
    }

    // ── 4. Tables ────────────────────────────────────────────────────
    if (tag === "table") {
      out += htmlToLatex(element);
      i++;
      continue;
    }

    // ── 5. Standard formatting ───────────────────────────────────────
    if (tag === "br") {
      out += "<br/>";
      i++;
      continue;
    }

    // ── 6. Image Handling ────────────────────────────────────────────
    if (tag === "img") {
      const src = element.getAttribute("src") || element.getAttribute("data-src") || "";
      if (src && !src.startsWith("blob:")) {
        const width =
          element.getAttribute("width") || (element as HTMLImageElement).naturalWidth || 0;
        const height =
          element.getAttribute("height") || (element as HTMLImageElement).naturalHeight || 0;
        const alt = (element.getAttribute("alt") || "").replace(/"/g, "&quot;");

        // Exclude 1x1 tracking pixels
        if (width !== 1 || height !== 1) {
          let absSrc = src;
          if (src.startsWith("//")) {
            absSrc = "https:" + src;
          } else if (src.startsWith("/") && typeof window !== "undefined") {
            absSrc = window.location.origin + src;
          }
          out += `<img src="${absSrc}" alt="${alt}" width="${width}" height="${height}" />`;
        }
      }
      i++;
      continue;
    }

    // Skip options, choice selections, and bottom headers
    if (
      tag === "button" ||
      tag === "nav" ||
      cls.includes("bottom") ||
      cls.includes("footer") ||
      cls.includes("action")
    ) {
      i++;
      continue;
    }

    if (tag === "input") {
      i++;
      continue;
    }

    if (options.skipOptions) {
      if (
        tag === "label" ||
        tag === "li" ||
        tag === "ul" ||
        tag === "ol" ||
        cls.includes("option") ||
        cls.includes("choice") ||
        cls.includes("answer")
      ) {
        i++;
        continue;
      }
    }

    if (tag === "ul") {
      out += `<ul>${walkNodes(element, options)}</ul>`;
      i++;
      continue;
    }

    if (tag === "ol") {
      out += `<ol>${walkNodes(element, options)}</ol>`;
      i++;
      continue;
    }

    if (tag === "li") {
      out += `<li>${walkNodes(element, options)}</li>`;
      i++;
      continue;
    }

    // Skip re-attempt links or instruction buttons
    if (tag === "div" || tag === "p" || tag === "span" || tag === "a" || tag === "button") {
      const rawText = (element.textContent || "").trim().toLowerCase();
      if (
        rawText.length < 120 &&
        (rawText.includes("re-attempt mode") ||
          rawText.includes("re-attempt the question") ||
          rawText.includes("view solution") ||
          rawText.includes("correct answer"))
      ) {
        i++;
        continue;
      }
    }

    if (tag === "p" || tag === "div") {
      const inner = walkNodes(element, options);
      out += "<br/><br/>" + inner + "<br/>";
      i++;
      continue;
    }

    if (tag === "b" || tag === "strong") {
      out += `<b>${walkNodes(element, options).trim()}</b>`;
      i++;
      continue;
    }

    if (tag === "i" || tag === "em") {
      out += `<i>${walkNodes(element, options).trim()}</i>`;
      i++;
      continue;
    }

    if (tag === "u") {
      out += `<u>${walkNodes(element, options).trim()}</u>`;
      i++;
      continue;
    }

    // Fallthrough recurrence
    out += walkNodes(element, options);
    i++;
  }

  return out;
}

function nextElementNode(
  children: Node[],
  startIdx: number
): { el: HTMLElement; idx: number } | null {
  for (let j = startIdx; j < children.length; j++) {
    const c = children[j];
    if (c.nodeType === Node.ELEMENT_NODE) {
      return { el: c as HTMLElement, idx: j };
    }
    if (c.nodeType === Node.TEXT_NODE && (c.textContent || "").trim() !== "") {
      return null;
    }
  }
  return null;
}

function prevElementNode(
  children: Node[],
  startIdx: number
): { el: HTMLElement; idx: number } | null {
  for (let j = startIdx; j >= 0; j--) {
    const c = children[j];
    if (c.nodeType === Node.ELEMENT_NODE) {
      return { el: c as HTMLElement, idx: j };
    }
    if (c.nodeType === Node.TEXT_NODE && (c.textContent || "").trim() !== "") {
      return null;
    }
  }
  return null;
}

function leafText(el: Node): string {
  let s = "";
  for (const c of el.childNodes) {
    if (c.nodeType === Node.TEXT_NODE) {
      s += c.textContent;
    } else if (c.nodeType === Node.ELEMENT_NODE) {
      s += leafText(c);
    }
  }
  return s;
}

function extractFractionPair(el: Element): [string, string] | null {
  const numEl = el.querySelector("[class*='num'], [class*='numerator']");
  const denEl = el.querySelector("[class*='den'], [class*='denominator']");
  if (numEl && denEl) {
    return [leafText(numEl).trim(), leafText(denEl).trim()];
  }

  const sup = el.querySelector("sup");
  const sub = el.querySelector("sub");
  if (sup && sub) {
    return [leafText(sup).trim(), leafText(sub).trim()];
  }

  if (el.children.length === 2) {
    return [leafText(el.children[0]).trim(), leafText(el.children[1]).trim()];
  }
  return null;
}

// ─── MathParser Class (testable wrapper around module functions) ──────────────
export class MathParser {
  /**
   * Converts a MathML string or Node to LaTeX using the module-level function.
   * Accepts either a raw HTML string (which will be parsed) or a Node.
   */
  mathmlToLatex(input: string | Node): string {
    if (typeof input === "string") {
      const dp = new DOMParser();
      const doc = dp.parseFromString(input, "text/html");
      const mathEl = doc.querySelector("math");
      if (!mathEl) return "";
      return mathmlToLatex(mathEl);
    }
    return mathmlToLatex(input);
  }

  /**
   * Strips HTML tags from a string and returns readable plain text.
   */
  extractReadableText(html: string): string {
    return html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Checks if an HTML string contains a table element.
   */
  hasTableContent(html: string): boolean {
    return /<table[\s>]/i.test(html);
  }

  /**
   * Converts an HTML element's contents to LaTeX/formatted text.
   */
  htmlToLatex(element: Element | null, options: { skipOptions?: boolean } = {}): string {
    return htmlToLatex(element, options);
  }
}

export const parser = new MathParser();

export function autoWrapMath(text: string): string {
  if (!text) return "";
  // Split text by HTML tags and already wrapped math blocks to avoid touching them
  const parts = text.split(/(<\/?[a-zA-Z0-9]+(?:\s+[^>]*?)?\s*\/?>|\$[^\$]+\$)/g);
  const MATH_WORDS = new Set([
    "sin", "cos", "tan", "cot", "sec", "cosec", "log", "ln", "lim", "det", 
    "mod", "max", "min", "deg", "div", "exp", "e"
  ]);
  const ENGLISH_SINGLE_LETTERS = new Set(["a", "A", "I"]);

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if ((part.startsWith("<") && part.endsWith(">")) || (part.startsWith("$") && part.endsWith("$"))) {
      continue;
    }

    const tokens: { type: string; text: string; role?: string }[] = [];
    let lastIndex = 0;
    const regex = /\\(?:[a-zA-Z]+|.)(?:\{[^{}]*\})*|\^\{[^{}]*\}|\_\{[^{}]*\}|\^[a-zA-Z0-9]|\_[a-zA-Z0-9]|&[a-zA-Z0-9#]+;|[0-9]+(?:\.[0-9]+)?|[+\-*/=<>~≈≡∝±∓]|[a-zA-Z]+/g;
    let match;
    while ((match = regex.exec(part)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ type: "other", text: part.slice(lastIndex, match.index) });
      }
      const tokText = match[0];
      let type = "word";
      if (tokText.startsWith("\\") || tokText.startsWith("^") || tokText.startsWith("_")) {
        type = "latex";
      } else if (tokText.startsWith("&")) {
        type = "entity";
      } else if (/^[0-9]/.test(tokText)) {
        type = "number";
      } else if (/^[+\-*/=<>~≈≡∝±∓]$/.test(tokText)) {
        type = "operator";
      }
      tokens.push({ type, text: tokText });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < part.length) {
      tokens.push({ type: "other", text: part.slice(lastIndex) });
    }

    const classified = tokens.map((t, idx) => {
      let role = "ambiguous";
      if (t.type === "latex" || t.type === "operator") {
        role = "math";
      } else if (t.type === "number") {
        role = "ambiguous";
      } else if (t.type === "word") {
        const len = t.text.length;
        if (len === 1) {
          if (ENGLISH_SINGLE_LETTERS.has(t.text)) {
            role = "text";
          } else {
            role = "math";
          }
        } else {
          if (MATH_WORDS.has(t.text.toLowerCase())) {
            role = "math";
          } else {
            const nextT = tokens[idx + 1];
            if (nextT && nextT.type === "latex" && (nextT.text.startsWith("^") || nextT.text.startsWith("_"))) {
              role = "math";
            } else {
              role = "text";
            }
          }
        }
      } else if (t.type === "other") {
        if (/[:;]/.test(t.text)) {
          role = "text";
        } else if (/^[0-9\s\(\)\[\]\{\}\.,?!'"\-–—]*$/.test(t.text)) {
          role = "ambiguous";
        } else {
          role = "text";
        }
      }
      return { ...t, role };
    });

    let resultPart = "";
    let idx = 0;
    while (idx < classified.length) {
      if (classified[idx].role === "text" || (classified[idx].role === "ambiguous" && !/[a-zA-Z0-9+\-*/=<>~≈≡∝±∓\^_\\]/.test(classified[idx].text))) {
        resultPart += classified[idx].text;
        idx++;
        continue;
      }
      let tempIdx = idx;
      let hasMathToken = false;
      let hasOperatorsOrVariables = false;
      while (tempIdx < classified.length) {
        if (classified[tempIdx].role === "text") break;
        if (classified[tempIdx].role === "math") {
          hasMathToken = true;
          hasOperatorsOrVariables = true;
        }
        if (classified[tempIdx].role === "ambiguous") {
          if (classified[tempIdx].type === "number" || /[0-9]/.test(classified[tempIdx].text)) {
            hasMathToken = true;
          }
        }
        tempIdx++;
      }
      const mathSequence = classified.slice(idx, tempIdx);
      let mathEnd = mathSequence.length;
      while (mathEnd > 0) {
        const lastTok = mathSequence[mathEnd - 1];
        if (lastTok.role === "ambiguous" && /^[\s\.,:;?!]*$/.test(lastTok.text)) {
          mathEnd--;
        } else {
          break;
        }
      }
      let mathStart = 0;
      while (mathStart < mathEnd) {
        const firstTok = mathSequence[mathStart];
        if (firstTok.role === "ambiguous" && /^[\s\.,:;?!]*$/.test(firstTok.text)) {
          mathStart++;
        } else {
          break;
        }
      }
      const validMathSequence = mathSequence.slice(mathStart, mathEnd);
      const rawMathStr = validMathSequence.map(t => t.text).join("");
      const cleanMathStr = rawMathStr.trim();
      const isRealMath = cleanMathStr.length > 0 && (
        hasOperatorsOrVariables || 
        cleanMathStr.includes("^") || 
        cleanMathStr.includes("_") || 
        cleanMathStr.includes("\\") ||
        /[0-9]+[a-zA-Z]/.test(cleanMathStr) ||
        /[a-zA-Z]\s*[+\-*/=<>~≈]\s*[0-9a-zA-Z]/.test(cleanMathStr) ||
        cleanMathStr.includes("=") || cleanMathStr.includes("<") || cleanMathStr.includes(">")
      );
      if (isRealMath) {
        for (let j = 0; j < mathStart; j++) resultPart += mathSequence[j].text;
        
        // Parse mathematical string using the parser pipeline
        const parsed = parseMathExpression(cleanMathStr);
        resultPart += "$" + parsed.latex + "$";
        
        for (let j = mathEnd; j < mathSequence.length; j++) resultPart += mathSequence[j].text;
        idx = tempIdx;
      } else {
        resultPart += classified[idx].text;
        idx++;
      }
    }
    parts[i] = resultPart;
  }
  return parts.join("");
}
