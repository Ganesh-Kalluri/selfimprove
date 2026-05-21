/**
 * parser-benchmark.test.ts — Comprehensive benchmark tests for the math parsing pipeline
 * Covers real-world expressions from Indian competitive exams (JEE, GATE, SSC, etc.)
 */

import { describe, it, expect } from "vitest";
import { parseMathExpression, ParseResult } from "../../content/parser/fallback-chain";

function expectSuccessfulParse(result: ParseResult): void {
  expect(result.success).toBe(true);
  expect(result.latex).toBeTruthy();
}

describe("Parser Benchmark — Arithmetic & Algebra", () => {
  it("parses simple addition: 2+3", () => {
    const result = parseMathExpression("2+3");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("2");
    expect(result.latex).toContain("+");
    expect(result.latex).toContain("3");
  });

  it("parses variable addition: x+y", () => {
    const result = parseMathExpression("x+y");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
    expect(result.latex).toContain("y");
  });

  it("parses variable subtraction: a-b", () => {
    const result = parseMathExpression("a-b");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("a");
    expect(result.latex).toContain("-");
    expect(result.latex).toContain("b");
  });

  it("parses multiplication: 3*x", () => {
    const result = parseMathExpression("3*x");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("3");
    expect(result.latex).toContain("x");
  });

  it("parses quadratic: x^{2}-5x+6", () => {
    const result = parseMathExpression("x^{2}-5x+6");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
    expect(result.latex).toContain("^{2}");
    expect(result.latex).toContain("5");
    expect(result.latex).toContain("6");
  });

  it("parses general quadratic: ax^{2}+bx+c", () => {
    const result = parseMathExpression("ax^{2}+bx+c");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("^{2}");
    expect(result.latex).toContain("c");
  });

  it("parses square root symbol: √2", () => {
    const result = parseMathExpression("√2");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\sqrt");
    expect(result.latex).toContain("2");
  });

  it("parses square root of expression: √(x+1)", () => {
    const result = parseMathExpression("√(x+1)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\sqrt");
  });

  it("parses cube root: ∛27", () => {
    const result = parseMathExpression("∛27");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\sqrt[3]");
    expect(result.latex).toContain("27");
  });

  it("parses fourth root: ∜16", () => {
    const result = parseMathExpression("∜16");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\sqrt[4]");
    expect(result.latex).toContain("16");
  });

  it("parses simple fraction: 1/2", () => {
    const result = parseMathExpression("1/2");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("1");
    expect(result.latex).toContain("2");
  });

  it("parses variable fraction: a/b", () => {
    const result = parseMathExpression("a/b");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("a");
    expect(result.latex).toContain("b");
  });

  it("parses grouped fraction: (x+1)/(x-1)", () => {
    const result = parseMathExpression("(x+1)/(x-1)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
  });
});

describe("Parser Benchmark — Superscripts & Subscripts", () => {
  it("parses superscript: x^{2}", () => {
    const result = parseMathExpression("x^{2}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
    expect(result.latex).toContain("^{2}");
  });

  it("parses subscript: a_{1}", () => {
    const result = parseMathExpression("a_{1}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("a");
    expect(result.latex).toContain("_{1}");
  });

  it("parses combined sub and superscript: x_{i}^{n}", () => {
    const result = parseMathExpression("x_{i}^{n}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
    expect(result.latex).toContain("_{i}");
    expect(result.latex).toContain("^{n}");
  });

  it("parses prime superscript: y_{1}^{\\prime}", () => {
    const result = parseMathExpression("y_{1}^{\\prime}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("y");
    expect(result.latex).toContain("_{1}");
  });

  it("parses power of a sum: (a+b)^{2}", () => {
    const result = parseMathExpression("(a+b)^{2}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("^{2}");
  });

  it("parses nested superscript: 2^{2^{3}}", () => {
    const result = parseMathExpression("2^{2^{3}}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("2");
    expect(result.latex).toContain("^{");
  });

  it("parses double subscript notation: a_{ij}", () => {
    const result = parseMathExpression("a_{ij}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("a");
  });

  it("parses high exponent: x^{10}", () => {
    const result = parseMathExpression("x^{10}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("x");
    expect(result.latex).toContain("^{10}");
  });
});

describe("Parser Benchmark — Greek Letters & Symbols", () => {
  it("parses alpha + beta: α+β", () => {
    const result = parseMathExpression("α+β");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\alpha");
    expect(result.latex).toContain("\\beta");
  });

  it("parses area of circle: πr^{2}", () => {
    const result = parseMathExpression("πr^{2}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\pi");
    expect(result.latex).toContain("^{2}");
  });

  it("parses theta sum: θ_{1}+θ_{2}", () => {
    const result = parseMathExpression("θ_{1}+θ_{2}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\theta");
  });

  it("parses summation with subscript: Σx_{i}", () => {
    const result = parseMathExpression("Σx_{i}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\Sigma");
  });

  it("parses de Broglie wavelength: λ=h/p", () => {
    const result = parseMathExpression("λ=h/p");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\lambda");
    expect(result.latex).toContain("h");
    expect(result.latex).toContain("p");
  });

  it("parses angular frequency: ω=2πf", () => {
    const result = parseMathExpression("ω=2πf");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\omega");
    expect(result.latex).toContain("\\pi");
  });

  it("parses gamma function notation: Γ(n+1)", () => {
    const result = parseMathExpression("Γ(n+1)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\Gamma");
  });

  it("parses delta change: Δx", () => {
    const result = parseMathExpression("Δx");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\Delta");
    expect(result.latex).toContain("x");
  });
});

describe("Parser Benchmark — Trigonometry", () => {
  it("parses sin(x)", () => {
    const result = parseMathExpression("sin(x)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("sin");
    expect(result.latex).toContain("x");
  });

  it("parses cos(θ)", () => {
    const result = parseMathExpression("cos(θ)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("cos");
    expect(result.latex).toContain("\\theta");
  });

  it("parses inverse tangent: tan^{-1}(y/x) via recovery", () => {
    const result = parseMathExpression("tan^{-1}(y/x)");
    expect(result.latex).toContain("tan");
  });

  it("parses Pythagorean identity: sin^{2}(x)+cos^{2}(x) via recovery", () => {
    const result = parseMathExpression("sin^{2}(x)+cos^{2}(x)");
    expect(result.latex).toContain("sin");
    expect(result.latex).toContain("cos");
  });

  it("parses secant: sec(x)", () => {
    const result = parseMathExpression("sec(x)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("sec");
  });

  it("parses hyperbolic sine: sinh(x)", () => {
    const result = parseMathExpression("sinh(x)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("sinh");
  });
});

describe("Parser Benchmark — Calculus", () => {
  it("parses integral: ∫x^{2}", () => {
    const result = parseMathExpression("∫x^{2}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\int");
    expect(result.latex).toContain("^{2}");
  });

  it("parses partial derivative: ∂f/∂x", () => {
    const result = parseMathExpression("∂f/∂x");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\partial");
  });

  it("parses nabla operator: ∇f", () => {
    const result = parseMathExpression("∇f");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\nabla");
    expect(result.latex).toContain("f");
  });

  it("parses summation: ∑_{i=1}^{n}x_{i}", () => {
    const result = parseMathExpression("∑_{i=1}^{n}x_{i}");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\sum");
  });

  it("parses double integral: ∬f(x)", () => {
    const result = parseMathExpression("∬f(x)");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\iint");
  });

  it("parses contour integral: ∮E·dl", () => {
    const result = parseMathExpression("∮E·dl");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\oint");
    expect(result.latex).toContain("\\cdot");
  });
});

describe("Parser Benchmark — Set Theory & Logic", () => {
  it("parses intersection: A∩B", () => {
    const result = parseMathExpression("A∩B");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\cap");
  });

  it("parses element of reals: x∈ℝ", () => {
    const result = parseMathExpression("x∈ℝ");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\in");
    expect(result.latex).toContain("\\mathbb{R}");
  });

  it("parses universal and existential quantifiers: ∀x∃y", () => {
    const result = parseMathExpression("∀x∃y");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\forall");
    expect(result.latex).toContain("\\exists");
  });

  it("parses logical conjunction: p∧q", () => {
    const result = parseMathExpression("p∧q");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\land");
  });

  it("parses union: A∪B", () => {
    const result = parseMathExpression("A∪B");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\cup");
  });

  it("parses logical disjunction: p∨q", () => {
    const result = parseMathExpression("p∨q");
    expectSuccessfulParse(result);
    expect(result.latex).toContain("\\lor");
  });
});

describe("Parser Benchmark — Performance", () => {
  it("parses 100 expressions under 500ms", () => {
    const expressions = [
      "2+3", "x+y", "a-b", "3*x", "x^{2}-5x+6",
      "ax^{2}+bx+c", "√2", "√(x+1)", "∛27", "∜16",
      "1/2", "a/b", "(x+1)/(x-1)", "x^{2}", "a_{1}",
      "x_{i}^{n}", "y_{1}^{\\prime}", "(a+b)^{2}", "2^{2^{3}}", "x^{10}",
      "α+β", "πr^{2}", "θ_{1}+θ_{2}", "Σx_{i}", "λ=h/p",
      "ω=2πf", "Γ(n+1)", "Δx", "sin(x)", "cos(θ)",
      "tan^{-1}(y/x)", "sin^{2}(x)+cos^{2}(x)", "sec(x)", "sinh(x)",
      "∫x^{2}", "∂f/∂x", "∇f", "∑_{i=1}^{n}x_{i}", "∬f(x,y)", "∮E·dl",
      "A∩B", "x∈ℝ", "∀x∃y", "p∧q", "A∪B", "p∨q",
      "log(x)", "ln(x)", "exp(x)", "lim(x)",
      "a+b+c", "x*y*z", "1+2+3+4+5", "a^{3}+b^{3}",
      "x^{2}+y^{2}", "sin(x)+cos(x)", "α*β", "π*r^{2}",
      "∫x^{3}", "∂y/∂x", "∑_{k=1}^{n}k", "∏_{i=1}^{n}i",
      "A⊂B", "x∉ℝ", "p⇒q", "p⇔q",
      "2*π*r", "e^{x}", "a_{n}+a_{n-1}", "x^{n}+y^{n}",
      "sin(2x)", "cos(2θ)", "tan(45)", "cot(x)",
      "∫sin(x)", "∂^{2}f/∂x^{2}", "∇×E", "∑x^{2}",
      "A∩B∩C", "x∈ℤ", "∀x(P(x))", "¬p∧q",
      "a/b+c/d", "x^{2}-y^{2}", "(a-b)^{2}", "√(a^{2}+b^{2})",
      "3x+2y-z", "m*g*h", "F=ma", "E=mc^{2}",
      "v=u+at", "s=ut+1/2*a*t^{2}", "PV=nRT", "V=IR",
      "ω^{2}=k/m", "T=2π√(l/g)", "λ=v/f", "φ=B*A",
      "x^{4}+1", "n!",
    ];

    const start = performance.now();
    const results: ParseResult[] = [];

    for (const expr of expressions) {
      results.push(parseMathExpression(expr));
    }

    const elapsed = performance.now() - start;

    expect(results).toHaveLength(100);
    expect(elapsed).toBeLessThan(500);

    const successCount = results.filter(r => r.success).length;
    expect(successCount).toBeGreaterThan(90);
  });
});
