/**
 * extractor-snipcss.test.ts — Unit tests for SnipCSS-inspired CSS-Aware Extraction Engine
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { StyleCollector } from "../../content/extractor/StyleCollector";
import { ComputedStyleCollector } from "../../content/extractor/ComputedStyleCollector";
import { VisibilityAnalyzer } from "../../content/extractor/VisibilityAnalyzer";
import { LayoutGraph } from "../../content/extractor/LayoutGraph";
import { ElementSerializer } from "../../content/extractor/ElementSerializer";
import { DOMSnapshot } from "../../content/extractor/DOMSnapshot";
import { StyleReconstruction } from "../../content/extractor/StyleReconstruction";

describe("SnipCSS Extraction Engine", () => {
  let containerEl: HTMLDivElement;

  beforeEach(() => {
    containerEl = document.createElement("div");
    containerEl.className = "test-question-container";
    document.body.appendChild(containerEl);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  describe("StyleCollector", () => {
    it("collects inline styles properly", () => {
      const child = document.createElement("p");
      child.style.color = "rgb(255, 0, 0)";
      child.style.fontSize = "16px";
      containerEl.appendChild(child);

      const styles = StyleCollector.collect(child);
      expect(styles.inline["color"]).toBe("rgb(255, 0, 0)");
      expect(styles.inline["font-size"]).toBe("16px");
    });

    it("traverses DOM parents to collect inherited styles", () => {
      containerEl.style.fontFamily = "Arial";
      containerEl.style.color = "rgb(0, 128, 0)";

      const child = document.createElement("span");
      containerEl.appendChild(child);

      const styles = StyleCollector.collect(child);
      expect(styles.inherited["font-family"]).toBe("Arial");
      expect(styles.inherited["color"]).toBe("rgb(0, 128, 0)");
    });

    it("extracts pseudo-elements using mock getComputedStyle pseudo-argument", () => {
      const pseudoEl = document.createElement("div");
      containerEl.appendChild(pseudoEl);

      // Mock getComputedStyle for pseudo-elements
      const spy = vi.spyOn(window, "getComputedStyle");
      spy.mockImplementation((el, pseudo) => {
        if (el === pseudoEl && pseudo === "::before") {
          return {
            getPropertyValue: (prop: string) => {
              if (prop === "content") return '"*"';
              if (prop === "color") return "rgb(255, 0, 0)";
              return "";
            }
          } as any;
        }
        return originalGetComputedStyle(el, pseudo);
      });

      const originalGetComputedStyle = window.getComputedStyle;
      const styles = StyleCollector.collect(pseudoEl);
      spy.mockRestore();

      expect(styles.pseudo).toHaveLength(1);
      expect(styles.pseudo[0].type).toBe("::before");
      expect(styles.pseudo[0].content).toBe('"*"');
      expect(styles.pseudo[0].styles["color"]).toBe("rgb(255, 0, 0)");
    });
  });

  describe("ComputedStyleCollector", () => {
    it("gathers layout, typography, visual, and CSS variables", () => {
      const child = document.createElement("div");
      child.style.display = "flex";
      child.style.color = "rgb(0, 0, 255)";
      child.style.setProperty("--custom-testbook-color", "#ffcc00");
      containerEl.appendChild(child);

      // Mock computed length and custom variables index
      const spy = vi.spyOn(window, "getComputedStyle");
      spy.mockImplementation((el) => {
        return {
          length: 4,
          0: "display",
          1: "color",
          2: "visibility",
          3: "--custom-testbook-color",
          getPropertyValue: (prop: string) => {
            if (prop === "display") return "flex";
            if (prop === "color") return "rgb(0, 0, 255)";
            if (prop === "visibility") return "visible";
            if (prop === "--custom-testbook-color") return "#ffcc00";
            return "";
          }
        } as any;
      });

      const collected = ComputedStyleCollector.collect(child);
      spy.mockRestore();

      expect(collected.layout["display"]).toBe("flex");
      expect(collected.visual["color"]).toBe("rgb(0, 0, 255)");
      expect(collected.variables["--custom-testbook-color"]).toBe("#ffcc00");
    });
  });

  describe("VisibilityAnalyzer", () => {
    it("reports display: none as hidden", () => {
      const child = document.createElement("div");
      child.style.display = "none";
      containerEl.appendChild(child);

      const analysis = VisibilityAnalyzer.analyze(child);
      expect(analysis.isVisible).toBe(false);
      expect(analysis.isHiddenByCSS).toBe(true);
      expect(analysis.score).toBe(0.0);
    });

    it("evaluates opacity scales correctly", () => {
      const child = document.createElement("div");
      child.style.opacity = "0";
      containerEl.appendChild(child);

      const spy = vi.spyOn(window, "getComputedStyle");
      spy.mockImplementation(() => {
        return {
          opacity: "0",
          display: "block",
          visibility: "visible",
          getPropertyValue: (p: string) => p === "opacity" ? "0" : "visible"
        } as any;
      });

      const analysis = VisibilityAnalyzer.analyze(child);
      spy.mockRestore();

      expect(analysis.isVisible).toBe(false);
      expect(analysis.isHiddenByCSS).toBe(true);
      expect(analysis.score).toBeLessThanOrEqual(0.1);
    });

    it("evaluates offscreen coordinates as non-visible", () => {
      const child = document.createElement("div");
      containerEl.appendChild(child);

      vi.spyOn(child, "getBoundingClientRect").mockReturnValue({
        left: -9999,
        right: -9900,
        top: 100,
        bottom: 200,
        width: 99,
        height: 100,
        x: -9999,
        y: 100,
        toJSON: () => {}
      } as DOMRect);

      const analysis = VisibilityAnalyzer.analyze(child);
      expect(analysis.isOffScreen).toBe(true);
      expect(analysis.score).toBe(0.3);
    });
  });

  describe("LayoutGraph", () => {
    it("correctly models coordinates and computes aspect ratios", () => {
      const graph = LayoutGraph.build(containerEl);
      expect(graph.tagName).toBe("div");
      expect(graph.className).toBe("test-question-container");
      expect(graph.rect.width).toBeDefined();
    });

    it("compares geometric elements to determine spatial similarity", () => {
      const elA = LayoutGraph.build(containerEl);
      const childB = document.createElement("div");
      childB.className = "test-question-container";
      document.body.appendChild(childB);
      const elB = LayoutGraph.build(childB);

      const score = LayoutGraph.calculateSpatialSimilarity(elA, elB);
      expect(score).toBeGreaterThan(0.7);

      document.body.removeChild(childB);
    });
  });

  describe("ElementSerializer", () => {
    it("flattens custom styling properties directly inline and strips junk", () => {
      const child = document.createElement("div");
      child.className = "clean-question";
      child.style.fontSize = "18px";

      const junk = document.createElement("script");
      junk.textContent = 'console.log("track");';
      child.appendChild(junk);

      const textNode = document.createTextNode("What is the speed of light?");
      child.appendChild(textNode);
      containerEl.appendChild(child);

      const spy = vi.spyOn(window, "getComputedStyle").mockImplementation(() => {
        return {
          length: 1,
          0: "font-size",
          getPropertyValue: (p: string) => p === "font-size" ? "18px" : ""
        } as any;
      });

      const serialized = ElementSerializer.serialize(child);
      spy.mockRestore();

      expect(serialized).toContain('style="font-size: 18px;"');
      expect(serialized).toContain("What is the speed of light?");
      expect(serialized).not.toContain("<script");
    });
  });

  describe("DOMSnapshot", () => {
    it("generates deterministic FNV-1a visual fingerprints", () => {
      const hashA = DOMSnapshot.computeStyleFingerprint(containerEl);
      const hashB = DOMSnapshot.computeStyleFingerprint(containerEl);
      expect(hashA).toBe(hashB);
      expect(hashA).toHaveLength(8);
    });

    it("performs self-healing matched recovery search on mutations", () => {
      const targetSnapshot = DOMSnapshot.capture(containerEl);

      // Now mutate/obfuscate the container classes
      containerEl.className = "obfuscated-random-xyz-container";

      const recovery = DOMSnapshot.findBestMatch(targetSnapshot, document.body);
      expect(recovery.element).toBe(containerEl);
      expect(recovery.confidence).toBeGreaterThanOrEqual(0.8);
    });
  });

  describe("StyleReconstruction", () => {
    it("reconstructs element markup, inline style and matches fonts/keyframes rules", () => {
      const child = document.createElement("div");
      child.style.fontFamily = "TestFont, sans-serif";
      child.style.animationName = "testSlide";
      containerEl.appendChild(child);

      // Mock styleSheets
      const mockRules = [
        {
          type: CSSRule.FONT_FACE_RULE,
          cssText: "@font-face { font-family: TestFont; src: url(font.woff); }",
          style: {
            getPropertyValue: (prop: string) => prop === "font-family" ? "TestFont" : ""
          }
        },
        {
          type: CSSRule.KEYFRAMES_RULE,
          name: "testSlide",
          cssText: "@keyframes testSlide { from { opacity: 0; } to { opacity: 1; } }"
        }
      ] as any[];

      const styleSheetsSpy = vi.spyOn(document, "styleSheets", "get").mockReturnValue([
        {
          cssRules: mockRules,
          rules: mockRules
        }
      ] as any);

      const html = StyleReconstruction.reconstruct(child);
      styleSheetsSpy.mockRestore();

      expect(html).toContain("@font-face");
      expect(html).toContain("@keyframes testSlide");
      expect(html).toContain("<div");
    });
  });
});
