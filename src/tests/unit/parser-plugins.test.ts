import { describe, it, expect } from "vitest";
import { pluginManager } from "../../content/parser/plugins/PluginManager";
import { parseMathExpression } from "../../content/parser/fallback-chain";

describe("Parser Plugin Architecture Tests", () => {
  describe("AlgebraPlugin", () => {
    it("should parse simple fractions", () => {
      const res = pluginManager.parseWithPlugins("5/2");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\frac{5}{2}");
      expect(res!.confidence).toBeGreaterThanOrEqual(0.9);
    });

    it("should parse logarithmic expressions", () => {
      const res = pluginManager.parseWithPlugins("log(100)");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\log(100)");

      const res2 = pluginManager.parseWithPlugins("ln(x)");
      expect(res2).not.toBeNull();
      expect(res2!.latex).toBe("\\ln(x)");
    });
  });

  describe("CalculusPlugin", () => {
    it("should parse standard integrals", () => {
      const res = pluginManager.parseWithPlugins("∫ x dx");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\int {x} \\, dx");
    });

    it("should parse limit expressions", () => {
      const res = pluginManager.parseWithPlugins("lim x->0 f(x)");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\lim_{x \\to 0} f(x)");
    });

    it("should parse derivative rates", () => {
      const res = pluginManager.parseWithPlugins("dy/dx");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\frac{dy}{dx}");
    });
  });

  describe("ChemistryPlugin", () => {
    it("should parse classic molecules", () => {
      const res = pluginManager.parseWithPlugins("H2O");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\text{H}_2\\text{O}");

      const res2 = pluginManager.parseWithPlugins("CO2");
      expect(res2).not.toBeNull();
      expect(res2!.latex).toBe("\\text{CO}_2");
    });

    it("should parse reaction equations", () => {
      const res = pluginManager.parseWithPlugins("H2 + O2 -> H2O");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\text{H}_2 + \\text{O}_2 \\rightarrow \\text{H}_2\\text{O}");
    });
  });

  describe("VectorsPlugin", () => {
    it("should parse cap hat coordinates", () => {
      const res = pluginManager.parseWithPlugins("2i + 3j - 4k");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("2\\hat{i} + 3\\hat{j} - 4\\hat{k}");
    });

    it("should parse magnitude expressions", () => {
      const res = pluginManager.parseWithPlugins("|a|");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\left| \\vec{a} \\right|");
    });
  });

  describe("MatricesPlugin", () => {
    it("should parse grid-row brackets", () => {
      const res = pluginManager.parseWithPlugins("[1,2;3,4]");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}");
    });
  });

  describe("ProbabilityPlugin", () => {
    it("should parse conditional probability", () => {
      const res = pluginManager.parseWithPlugins("P(A|B)");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("P(A \\mid B)");
    });

    it("should parse combinations and permutations", () => {
      const res = pluginManager.parseWithPlugins("5C2");
      expect(res).not.toBeNull();
      expect(res!.latex).toBe("{}^{5}\\text{C}_{2}");

      const res2 = pluginManager.parseWithPlugins("5P2");
      expect(res2).not.toBeNull();
      expect(res2!.latex).toBe("{}^{5}\\text{P}_{2}");
    });
  });

  describe("Full Fallback Chain Integration", () => {
    it("should delegate to plugins in full parser entry point", () => {
      const result = parseMathExpression("H2O");
      expect(result.success).toBe(true);
      expect(result.latex).toBe("\\text{H}_2\\text{O}");
    });
  });
});
