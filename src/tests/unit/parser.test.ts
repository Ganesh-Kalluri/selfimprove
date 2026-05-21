/**
 * parser.test.ts — Vitest unit tests for the MathParser
 */

import { describe, it, expect } from "vitest";
import { MathParser, normalizePlainTextMath } from "../../content/parser";

const parser = new MathParser();

describe("MathParser - MathML to LaTeX Conversion", () => {
  describe("Basic operators", () => {
    it("converts mi to latex variable", () => {
      const mathml = `<math><mi>x</mi></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("x");
    });

    it("converts mn to latex number", () => {
      const mathml = `<math><mn>42</mn></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("42");
    });

    it("converts mfrac to \\frac{}{}", () => {
      const mathml = `<math><mfrac><mn>1</mn><mn>2</mn></mfrac></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("\\frac{1}{2}");
    });

    it("converts msqrt to \\sqrt{}", () => {
      const mathml = `<math><msqrt><mn>9</mn></msqrt></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("\\sqrt{9}");
    });

    it("converts msup to superscript", () => {
      const mathml = `<math><msup><mi>x</mi><mn>2</mn></msup></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("x^{2}");
    });

    it("converts msub to subscript", () => {
      const mathml = `<math><msub><mi>a</mi><mn>1</mn></msub></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("a_{1}");
    });
  });

  describe("Greek letters", () => {
    it("converts alpha symbol", () => {
      const mathml = `<math><mi>α</mi></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("\\alpha");
    });

    it("converts pi symbol", () => {
      const mathml = `<math><mi>π</mi></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("\\pi");
    });
  });

  describe("Operators", () => {
    it("converts ≤ to \\le", () => {
      const mathml = `<math><mo>≤</mo></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("\\le");
    });

    it("converts ± to \\pm", () => {
      const mathml = `<math><mo>±</mo></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("\\pm");
    });

    it("converts × to \\times", () => {
      const mathml = `<math><mo>×</mo></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("\\times");
    });
  });

  describe("Complete expressions", () => {
    it("converts quadratic formula expression correctly", () => {
      const mathml = `<math><mfrac><mrow><mo>-</mo><mi>b</mi><mo>+</mo><msqrt><mrow><msup><mi>b</mi><mn>2</mn></msup><mo>-</mo><mn>4</mn><mi>a</mi><mi>c</mi></mrow></msqrt></mrow><mrow><mn>2</mn><mi>a</mi></mrow></mfrac></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toContain("\\frac");
      expect(result).toContain("\\sqrt");
    });

    it("returns empty string for empty math element", () => {
      const mathml = `<math></math>`;
      const result = parser.mathmlToLatex(mathml);
      expect(result).toBe("");
    });

    it("handles malformed MathML gracefully without throwing", () => {
      const badMathml = `<math><mfrac><mn>1</math>`;
      expect(() => parser.mathmlToLatex(badMathml)).not.toThrow();
    });
  });
});

describe("MathParser - Text Processing", () => {
  describe("stripMath", () => {
    it("strips inline math and returns question text only", () => {
      const html = `<p>Find x such that <math><mi>x</mi><mo>+</mo><mn>2</mn><mo>=</mo><mn>5</mn></math></p>`;
      const text = parser.extractReadableText(html);
      expect(text).toContain("Find x such that");
    });
  });

  describe("hasTableContent", () => {
    it("detects table in HTML", () => {
      const html = `<table><tr><td>A</td></tr></table>`;
      expect(parser.hasTableContent(html)).toBe(true);
    });

    it("returns false for HTML without table", () => {
      const html = `<p>Simple paragraph question</p>`;
      expect(parser.hasTableContent(html)).toBe(false);
    });
  });

  describe("htmlToLatex list parsing", () => {
    it("preserves list tags when skipOptions is false", () => {
      const div = document.createElement("div");
      div.innerHTML = `<ul><li>Option 1</li><li>Option 2</li></ul>`;
      const result = parser.htmlToLatex(div, { skipOptions: false });
      expect(result).toContain("<ul>");
      expect(result).toContain("<li>Option 1</li>");
      expect(result).toContain("<li>Option 2</li>");
      expect(result).toContain("</ul>");
    });
    it("skips list tags when skipOptions is true", () => {
      const div = document.createElement("div");
      div.innerHTML = `<ul><li>Option 1</li><li>Option 2</li></ul>`;
      const result = parser.htmlToLatex(div, { skipOptions: true });
      expect(result).not.toContain("<ul>");
      expect(result).not.toContain("<li>");
      expect(result).not.toContain("Option 1");
    });
  });

  describe("normalizePlainTextMath helper", () => {
    it("converts plain text superscripts and subscripts to LaTeX", () => {
      expect(normalizePlainTextMath("(121)³")).toContain("$(121)^{3}$");
      expect(normalizePlainTextMath("x³")).toContain("x^{3}");
      expect(normalizePlainTextMath("θ₁")).toContain("\\theta_{1}");
    });

    it("converts lone math symbols to LaTeX", () => {
      expect(normalizePlainTextMath("Planck constant ℏ and wavelength λ")).toContain("\\hbar");
      expect(normalizePlainTextMath("Planck constant ℏ and wavelength λ")).toContain("\\lambda");
    });

    it("converts set operators and logic to LaTeX", () => {
      expect(normalizePlainTextMath("A ∩ B = ∅")).toContain("\\cap");
      expect(normalizePlainTextMath("A ∩ B = ∅")).toContain("\\emptyset");
      expect(normalizePlainTextMath("x ∈ A")).toContain("x $\\in$ A");
    });

    it("converts new logical, arrow, prime, blackboard bold, and physics symbols to LaTeX", () => {
      // Logic
      expect(normalizePlainTextMath("p ∧ q")).toContain("\\land");
      expect(normalizePlainTextMath("p ∨ q")).toContain("\\lor");
      expect(normalizePlainTextMath("¬p")).toContain("\\neg");
      
      // Integrals & Arrows
      expect(normalizePlainTextMath("∯ B · dA")).toContain("\\oiint");
      expect(normalizePlainTextMath("A ↑")).toContain("\\uparrow");
      expect(normalizePlainTextMath("equilibrium ⇌")).toContain("\\rightleftharpoons");

      // Primes
      expect(normalizePlainTextMath("f′(x)")).toContain("f $^{\\prime}$ (x)");

      // Number sets
      expect(normalizePlainTextMath("x ∈ ℝ")).toContain("\\mathbb{R}");
      expect(normalizePlainTextMath("y ∈ ℂ")).toContain("\\mathbb{C}");
      expect(normalizePlainTextMath("v ∈ 𝔸")).toContain("\\mathbb{A}");
      expect(normalizePlainTextMath("d ∈ 𝕕")).toContain("\\mathbb{d}");

      // Micro sign units
      expect(normalizePlainTextMath("10 µF")).toContain("\\mu");
    });
  });
});
