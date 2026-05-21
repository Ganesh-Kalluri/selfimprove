/**
 * ChemistryPlugin.ts — Parser Plugin for Chemistry Notations
 * Handles chemical elements, subscript number formatting, molecular arrows, ions.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";

export class ChemistryPlugin implements ParserPlugin {
  public name = "ChemistryPlugin";
  public priority = 70;

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    if (trimmed.startsWith("lim")) return false;
    // Match common chemical indicators like H2O, CO2, H2SO4, NaOH, ions, arrows
    return (
      /H2O|CO2|NaCl|H2SO4|NaOH|HCl|C6H12O6/i.test(trimmed) ||
      trimmed.includes("->") ||
      trimmed.includes("⇌") ||
      trimmed.includes("→") ||
      trimmed.includes("\\rightarrow")
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Direct match H2O
    if (trimmed === "H2O") {
      return {
        latex: "\\text{H}_2\\text{O}",
        confidence: 0.98
      };
    }

    // Direct match CO2
    if (trimmed === "CO2") {
      return {
        latex: "\\text{CO}_2",
        confidence: 0.98
      };
    }

    // Direct match H2SO4
    if (trimmed === "H2SO4") {
      return {
        latex: "\\text{H}_2\\text{SO}_4",
        confidence: 0.98
      };
    }

    // Chemical equation with arrow e.g. H2 + O2 -> H2O
    if (trimmed.includes("->") || trimmed.includes("→") || trimmed.includes("\\rightarrow")) {
      const parts = trimmed.split(/->|→|\\rightarrow/);
      if (parts.length === 2) {
        const left = this.formatChemicalCompounds(parts[0]);
        const right = this.formatChemicalCompounds(parts[1]);
        return {
          latex: `${left} \\rightarrow ${right}`,
          confidence: 0.95
        };
      }
    }

    return null;
  }

  private formatChemicalCompounds(text: string): string {
    return text.trim().split(/\s*\+\s*/).map(comp => {
      return comp.replace(/([A-Z][a-z]?)([0-9]*)/g, (m, el, n) => {
        return `\\text{${el}}${n ? `_${n}` : ""}`;
      });
    }).join(" + ");
  }
}
