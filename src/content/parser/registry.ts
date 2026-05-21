/**
 * registry.ts — Universal Symbol Registry
 * Provides comprehensive classification and translation mapping for mathematical,
 * physical, chemical, quantum, and engineering symbols.
 */

export interface RegistrySymbol {
  tex: string;
  category: string;
  role: "variable" | "operator" | "constant" | "unit" | "function" | "accent" | "relation";
  name?: string;
}

export const GREEK_SYMBOLS: { [key: string]: RegistrySymbol } = {
  // Lowercase
  "α": { tex: "\\alpha", category: "greek", role: "variable", name: "alpha" },
  "β": { tex: "\\beta", category: "greek", role: "variable", name: "beta" },
  "γ": { tex: "\\gamma", category: "greek", role: "variable", name: "gamma" },
  "δ": { tex: "\\delta", category: "greek", role: "variable", name: "delta" },
  "ε": { tex: "\\epsilon", category: "greek", role: "variable", name: "epsilon" },
  "ζ": { tex: "\\zeta", category: "greek", role: "variable", name: "zeta" },
  "η": { tex: "\\eta", category: "greek", role: "variable", name: "eta" },
  "θ": { tex: "\\theta", category: "greek", role: "variable", name: "theta" },
  "ι": { tex: "\\iota", category: "greek", role: "variable", name: "iota" },
  "κ": { tex: "\\kappa", category: "greek", role: "variable", name: "kappa" },
  "λ": { tex: "\\lambda", category: "greek", role: "variable", name: "lambda" },
  "μ": { tex: "\\mu", category: "greek", role: "variable", name: "mu" },
  "µ": { tex: "\\mu", category: "greek", role: "variable", name: "micro" },
  "ν": { tex: "\\nu", category: "greek", role: "variable", name: "nu" },
  "ξ": { tex: "\\xi", category: "greek", role: "variable", name: "xi" },
  "ο": { tex: "o", category: "greek", role: "variable", name: "omicron" },
  "π": { tex: "\\pi", category: "greek", role: "variable", name: "pi" },
  "ρ": { tex: "\\rho", category: "greek", role: "variable", name: "rho" },
  "σ": { tex: "\\sigma", category: "greek", role: "variable", name: "sigma" },
  "τ": { tex: "\\tau", category: "greek", role: "variable", name: "tau" },
  "υ": { tex: "\\upsilon", category: "greek", role: "variable", name: "upsilon" },
  "φ": { tex: "\\phi", category: "greek", role: "variable", name: "phi" },
  "χ": { tex: "\\chi", category: "greek", role: "variable", name: "chi" },
  "ψ": { tex: "\\psi", category: "greek", role: "variable", name: "psi" },
  "ω": { tex: "\\omega", category: "greek", role: "variable", name: "omega" },
  "ϕ": { tex: "\\phi", category: "greek", role: "variable", name: "phi-variant" },
  "ϵ": { tex: "\\epsilon", category: "greek", role: "variable", name: "epsilon-variant" },
  "ϑ": { tex: "\\vartheta", category: "greek", role: "variable", name: "theta-variant" },
  "ϖ": { tex: "\\varpi", category: "greek", role: "variable", name: "pi-variant" },
  "ϱ": { tex: "\\varrho", category: "greek", role: "variable", name: "rho-variant" },
  "ς": { tex: "\\varsigma", category: "greek", role: "variable", name: "sigma-variant" },

  // Uppercase
  "Γ": { tex: "\\Gamma", category: "greek", role: "variable", name: "Gamma" },
  "Δ": { tex: "\\Delta", category: "greek", role: "variable", name: "Delta" },
  "Θ": { tex: "\\Theta", category: "greek", role: "variable", name: "Theta" },
  "Λ": { tex: "\\Lambda", category: "greek", role: "variable", name: "Lambda" },
  "Ξ": { tex: "\\Xi", category: "greek", role: "variable", name: "Xi" },
  "Π": { tex: "\\Pi", category: "greek", role: "variable", name: "Pi" },
  "Σ": { tex: "\\Sigma", category: "greek", role: "variable", name: "Sigma" },
  "Υ": { tex: "\\Upsilon", category: "greek", role: "variable", name: "Upsilon" },
  "Φ": { tex: "\\Phi", category: "greek", role: "variable", name: "Phi" },
  "Ψ": { tex: "\\Psi", category: "greek", role: "variable", name: "Psi" },
  "Ω": { tex: "\\Omega", category: "greek", role: "variable", name: "Omega" }
};

export const CALCULUS_SYMBOLS: { [key: string]: RegistrySymbol } = {
  "∫": { tex: "\\int", category: "calculus", role: "operator", name: "integral" },
  "∬": { tex: "\\iint", category: "calculus", role: "operator", name: "double-integral" },
  "∭": { tex: "\\iiint", category: "calculus", role: "operator", name: "triple-integral" },
  "∮": { tex: "\\oint", category: "calculus", role: "operator", name: "contour-integral" },
  "∯": { tex: "\\oiint", category: "calculus", role: "operator", name: "surface-integral" },
  "∰": { tex: "\\oiiint", category: "calculus", role: "operator", name: "volume-integral" },
  "∂": { tex: "\\partial", category: "calculus", role: "operator", name: "partial-differential" },
  "∇": { tex: "\\nabla", category: "calculus", role: "operator", name: "nabla-del" },
  "∆": { tex: "\\Delta", category: "calculus", role: "operator", name: "laplacian" }
};

export const LOGIC_SET_SYMBOLS: { [key: string]: RegistrySymbol } = {
  "∈": { tex: "\\in", category: "sets", role: "relation", name: "element-of" },
  "∉": { tex: "\\notin", category: "sets", role: "relation", name: "not-element-of" },
  "∩": { tex: "\\cap", category: "sets", role: "operator", name: "intersection" },
  "∪": { tex: "\\cup", category: "sets", role: "operator", name: "union" },
  "⊂": { tex: "\\subset", category: "sets", role: "relation", name: "proper-subset" },
  "⊃": { tex: "\\supset", category: "sets", role: "relation", name: "proper-superset" },
  "⊆": { tex: "\\subseteq", category: "sets", role: "relation", name: "subset-or-equal" },
  "⊇": { tex: "\\supseteq", category: "sets", role: "relation", name: "superset-or-equal" },
  "⊄": { tex: "\\nsubset", category: "sets", role: "relation", name: "not-subset" },
  "⊅": { tex: "\\nsupset", category: "sets", role: "relation", name: "not-superset" },
  "⊈": { tex: "\\nsubseteq", category: "sets", role: "relation", name: "not-subset-equal" },
  "⊉": { tex: "\\nsupseteq", category: "sets", role: "relation", name: "not-superset-equal" },
  "∅": { tex: "\\emptyset", category: "sets", role: "constant", name: "empty-set" },
  "∀": { tex: "\\forall", category: "logic", role: "operator", name: "for-all" },
  "∃": { tex: "\\exists", category: "logic", role: "operator", name: "there-exists" },
  "∄": { tex: "\\nexists", category: "logic", role: "operator", name: "there-does-not-exist" },
  "∧": { tex: "\\land", category: "logic", role: "operator", name: "logical-and" },
  "∨": { tex: "\\lor", category: "logic", role: "operator", name: "logical-or" },
  "¬": { tex: "\\neg", category: "logic", role: "operator", name: "logical-not" },
  "⊕": { tex: "\\oplus", category: "logic", role: "operator", name: "xor" },
  "⇒": { tex: "\\implies", category: "logic", role: "relation", name: "implies" },
  "⇔": { tex: "\\iff", category: "logic", role: "relation", name: "iff" },
  "⊢": { tex: "\\vdash", category: "logic", role: "relation", name: "provable" },
  "⊨": { tex: "\\vDash", category: "logic", role: "relation", name: "models" }
};

export const PHYSICS_ENGINEERING_SYMBOLS: { [key: string]: RegistrySymbol } = {
  // Constants
  "ℏ": { tex: "\\hbar", category: "physics", role: "constant", name: "reduced-planck" },
  "ℓ": { tex: "\\ell", category: "physics", role: "variable", name: "length" },
  "℘": { tex: "\\wp", category: "math", role: "variable", name: "weierstrass-p" },
  "ℜ": { tex: "\\Re", category: "math", role: "operator", name: "real-part" },
  "ℑ": { tex: "\\Im", category: "math", role: "operator", name: "imaginary-part" },
  "ℵ": { tex: "\\aleph", category: "math", role: "constant", name: "aleph" },
  "℧": { tex: "\\mho", category: "engineering", role: "unit", name: "mho" },
  
  // Units & acc
  "Å": { tex: "\\text{\\AA}", category: "physics", role: "unit", name: "angstrom" },
  "Å": { tex: "\\text{\\AA}", category: "physics", role: "unit", name: "angstrom" },
  "°": { tex: "^\\circ", category: "physics", role: "unit", name: "degree" },
  "℃": { tex: "^\\circ\\text{C}", category: "physics", role: "unit", name: "celsius" },
  "℉": { tex: "^\\circ\\text{F}", category: "physics", role: "unit", name: "fahrenheit" },
  "Ω": { tex: "\\Omega", category: "engineering", role: "unit", name: "ohm" },
  "K": { tex: "K", category: "physics", role: "unit", name: "kelvin" },
  "ℱ": { tex: "\\mathcal{F}", category: "physics", role: "variable", name: "faraday-constant-or-fourier" },
  "ℒ": { tex: "\\mathcal{L}", category: "physics", role: "variable", name: "lagrangian" }
};

export const MATH_OPERATORS_RELATIONS: { [key: string]: RegistrySymbol } = {
  "∝": { tex: "\\propto", category: "operators", role: "relation", name: "proportional-to" },
  "≈": { tex: "\\approx", category: "operators", role: "relation", name: "approximately-equal" },
  "≡": { tex: "\\equiv", category: "operators", role: "relation", name: "equivalent" },
  "≠": { tex: "\\ne", category: "operators", role: "relation", name: "not-equal" },
  "≤": { tex: "\\le", category: "operators", role: "relation", name: "less-than-or-equal" },
  "≥": { tex: "\\ge", category: "operators", role: "relation", name: "greater-than-or-equal" },
  "×": { tex: "\\times", category: "operators", role: "operator", name: "multiply" },
  "÷": { tex: "\\div", category: "operators", role: "operator", name: "divide" },
  "±": { tex: "\\pm", category: "operators", role: "operator", name: "plus-minus" },
  "∓": { tex: "\\mp", category: "operators", role: "operator", name: "minus-plus" },
  "·": { tex: "\\cdot", category: "operators", role: "operator", name: "dot-product" },
  "∑": { tex: "\\sum", category: "operators", role: "operator", name: "summation" },
  "∏": { tex: "\\prod", category: "operators", role: "operator", name: "product" },
  "√": { tex: "\\sqrt", category: "operators", role: "operator", name: "square-root" },
  "∛": { tex: "\\sqrt[3]", category: "operators", role: "operator", name: "cube-root" },
  "∜": { tex: "\\sqrt[4]", category: "operators", role: "operator", name: "fourth-root" },
  "∼": { tex: "\\sim", category: "operators", role: "relation", name: "similar-to" },
  "∽": { tex: "\\sim", category: "operators", role: "relation", name: "similar-variant" },
  "≃": { tex: "\\simeq", category: "operators", role: "relation", name: "asymptotic-equal" },
  "≅": { tex: "\\cong", category: "operators", role: "relation", name: "congruent" },
  "≪": { tex: "\\ll", category: "operators", role: "relation", name: "much-less-than" },
  "≫": { tex: "\\gg", category: "operators", role: "relation", name: "much-greater-than" },
  "≮": { tex: "\\nless", category: "operators", role: "relation", name: "not-less-than" },
  "≯": { tex: "\\ngtr", category: "operators", role: "relation", name: "not-greater-than" },
  "≰": { tex: "\\nleq", category: "operators", role: "relation", name: "not-less-equal" },
  "≱": { tex: "\\ngeq", category: "operators", role: "relation", name: "not-greater-equal" },
  "≔": { tex: "\\coloneqq", category: "operators", role: "relation", name: "defined-as" },
  "≕": { tex: "\\eqqcolon", category: "operators", role: "relation", name: "equal-and-defines" },
  "∗": { tex: "\\ast", category: "operators", role: "operator", name: "asterisk" },
  "∘": { tex: "\\circ", category: "operators", role: "operator", name: "composition" },
  "∞": { tex: "\\infty", category: "constants", role: "constant", name: "infinity" }
};

export const ARROW_SYMBOLS: { [key: string]: RegistrySymbol } = {
  "→": { tex: "\\rightarrow", category: "arrows", role: "relation", name: "right-arrow" },
  "←": { tex: "\\leftarrow", category: "arrows", role: "relation", name: "left-arrow" },
  "↔": { tex: "\\leftrightarrow", category: "arrows", role: "relation", name: "left-right-arrow" },
  "⇒": { tex: "\\Rightarrow", category: "arrows", role: "relation", name: "implies-arrow" },
  "⇐": { tex: "\\Leftarrow", category: "arrows", role: "relation", name: "left-double-arrow" },
  "⇔": { tex: "\\Leftrightarrow", category: "arrows", role: "relation", name: "iff-arrow" },
  "↑": { tex: "\\uparrow", category: "arrows", role: "relation", name: "up-arrow" },
  "↓": { tex: "\\downarrow", category: "arrows", role: "relation", name: "down-arrow" },
  "↕": { tex: "\\updownarrow", category: "arrows", role: "relation", name: "up-down-arrow" },
  "⇑": { tex: "\\Uparrow", category: "arrows", role: "relation", name: "up-double-arrow" },
  "⇓": { tex: "\\Downarrow", category: "arrows", role: "relation", name: "down-double-arrow" },
  "⇕": { tex: "\\Updownarrow", category: "arrows", role: "relation", name: "up-down-double-arrow" },
  "⇀": { tex: "\\rightharpoonup", category: "arrows", role: "relation", name: "right-harpoon" },
  "↼": { tex: "\\leftharpoonup", category: "arrows", role: "relation", name: "left-harpoon" },
  "⇌": { tex: "\\rightleftharpoons", category: "arrows", role: "relation", name: "equilibrium" },
  "⇄": { tex: "\\rightleftarrows", category: "arrows", role: "relation", name: "right-left-arrows" },
  "⇆": { tex: "\\leftrightarrows", category: "arrows", role: "relation", name: "left-right-arrows" },
  "⇅": { tex: "\\updownarrows", category: "arrows", role: "relation", name: "up-down-arrows" },
  "⇇": { tex: "\\leftleft", category: "arrows", role: "relation", name: "two-left-arrows" },
  "⇉": { tex: "\\rightright", category: "arrows", role: "relation", name: "two-right-arrows" },
  "⇈": { tex: "\\upuparrows", category: "arrows", role: "relation", name: "two-up-arrows" },
  "⇊": { tex: "\\downdownarrows", category: "arrows", role: "relation", name: "two-down-arrows" }
};

export const BLACKBOARD_BOLD: { [key: string]: RegistrySymbol } = {
  "𝔸": { tex: "\\mathbb{A}", category: "sets", role: "constant" },
  "𝔹": { tex: "\\mathbb{B}", category: "sets", role: "constant" },
  "ℂ": { tex: "\\mathbb{C}", category: "sets", role: "constant", name: "complex-numbers" },
  "𝔻": { tex: "\\mathbb{D}", category: "sets", role: "constant" },
  "𝔼": { tex: "\\mathbb{E}", category: "sets", role: "constant", name: "expectation" },
  "𝔽": { tex: "\\mathbb{F}", category: "sets", role: "constant" },
  "𝔾": { tex: "\\mathbb{G}", category: "sets", role: "constant" },
  "ℍ": { tex: "\\mathbb{H}", category: "sets", role: "constant", name: "quaternions" },
  "𝕀": { tex: "\\mathbb{I}", category: "sets", role: "constant", name: "identity-matrix" },
  "𝕁": { tex: "\\mathbb{J}", category: "sets", role: "constant" },
  "𝕂": { tex: "\\mathbb{K}", category: "sets", role: "constant" },
  "𝕃": { tex: "\\mathbb{L}", category: "sets", role: "constant" },
  "𝕄": { tex: "\\mathbb{M}", category: "sets", role: "constant" },
  "ℕ": { tex: "\\mathbb{N}", category: "sets", role: "constant", name: "natural-numbers" },
  "𝕆": { tex: "\\mathbb{O}", category: "sets", role: "constant" },
  "ℙ": { tex: "\\mathbb{P}", category: "sets", role: "constant", name: "probability" },
  "ℚ": { tex: "\\mathbb{Q}", category: "sets", role: "constant", name: "rational-numbers" },
  "ℝ": { tex: "\\mathbb{R}", category: "sets", role: "constant", name: "real-numbers" },
  "𝕊": { tex: "\\mathbb{S}", category: "sets", role: "constant" },
  "𝕋": { tex: "\\mathbb{T}", category: "sets", role: "constant" },
  "𝕌": { tex: "\\mathbb{U}", category: "sets", role: "constant" },
  "𝕍": { tex: "\\mathbb{V}", category: "sets", role: "constant" },
  "𝕎": { tex: "\\mathbb{W}", category: "sets", role: "constant" },
  "𝕏": { tex: "\\mathbb{X}", category: "sets", role: "constant" },
  "𝕐": { tex: "\\mathbb{Y}", category: "sets", role: "constant" },
  "ℤ": { tex: "\\mathbb{Z}", category: "sets", role: "constant", name: "integers" },
  "𝕔": { tex: "\\mathbb{c}", category: "sets", role: "constant" },
  "𝕕": { tex: "\\mathbb{d}", category: "sets", role: "constant" },
  "𝕖": { tex: "\\mathbb{e}", category: "sets", role: "constant" },
  "𝕘": { tex: "\\mathbb{g}", category: "sets", role: "constant" },
  "𝕚": { tex: "\\mathbb{i}", category: "sets", role: "constant" },
  "𝕛": { tex: "\\mathbb{j}", category: "sets", role: "constant" },
  "𝕜": { tex: "\\mathbb{k}", category: "sets", role: "constant" },
  "𝕞": { tex: "\\mathbb{m}", category: "sets", role: "constant" },
  "𝕟": { tex: "\\mathbb{n}", category: "sets", role: "constant" },
  "𝕠": { tex: "\\mathbb{o}", category: "sets", role: "constant" },
  "𝕡": { tex: "\\mathbb{p}", category: "sets", role: "constant" },
  "𝕢": { tex: "\\mathbb{q}", category: "sets", role: "constant" },
  "𝕣": { tex: "\\mathbb{r}", category: "sets", role: "constant" },
  "𝕤": { tex: "\\mathbb{s}", category: "sets", role: "constant" },
  "𝕥": { tex: "\\mathbb{t}", category: "sets", role: "constant" },
  "𝕦": { tex: "\\mathbb{u}", category: "sets", role: "constant" },
  "𝕧": { tex: "\\mathbb{v}", category: "sets", role: "constant" },
  "𝕨": { tex: "\\mathbb{w}", category: "sets", role: "constant" },
  "𝕩": { tex: "\\mathbb{x}", category: "sets", role: "constant" },
  "𝕪": { tex: "\\mathbb{y}", category: "sets", role: "constant" },
  "𝕫": { tex: "\\mathbb{z}", category: "sets", role: "constant" }
};

export const PRIME_SYMBOLS: { [key: string]: RegistrySymbol } = {
  "′": { tex: "\\prime", category: "primes", role: "operator", name: "prime" },
  "″": { tex: "\\prime\\prime", category: "primes", role: "operator", name: "double-prime" },
  "‴": { tex: "\\prime\\prime\\prime", category: "primes", role: "operator", name: "triple-prime" },
  "⁗": { tex: "\\prime\\prime\\prime\\prime", category: "primes", role: "operator", name: "quadruple-prime" },
  "‵": { tex: "\\backprime", category: "primes", role: "operator", name: "backprime" }
};

// Combine all symbols in a central index
export const UNIVERSAL_SYMBOL_REGISTRY: { [key: string]: RegistrySymbol } = {
  ...GREEK_SYMBOLS,
  ...CALCULUS_SYMBOLS,
  ...LOGIC_SET_SYMBOLS,
  ...PHYSICS_ENGINEERING_SYMBOLS,
  ...MATH_OPERATORS_RELATIONS,
  ...ARROW_SYMBOLS,
  ...BLACKBOARD_BOLD,
  ...PRIME_SYMBOLS
};

export const TRIGONOMETRIC_FUNCTIONS = new Set([
  "sin", "cos", "tan", "csc", "sec", "cot",
  "sinh", "cosh", "tanh", "csch", "sech", "coth",
  "arcsin", "arccos", "arctan", "arccsc", "arcsec", "arccot"
]);

export const MATH_FUNCTIONS = new Set([
  ...TRIGONOMETRIC_FUNCTIONS,
  "ln", "log", "exp", "lim", "det", "trace", "mod", "max", "min", "sup", "inf", "gcd", "lcm"
]);

export const QUANTUM_NOTATIONS = {
  bra: /^\\langle\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\|$/,
  ket: /^\|\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\\rangle$/,
  braket: /^\\langle\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\|\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\\rangle$/,
  braketOp: /^\\langle\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\|\s*([^|]+)\s*\|\s*([a-zA-Z0-9\psi\phi\chi\eta\alpha\beta]+)\s*\\rangle$/
};
