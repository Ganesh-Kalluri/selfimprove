/**
 * VectorsPlugin.ts — Parser Plugin for Vector & Coordinate Notations
 * Handles vector arrows, unit hats, dot products, cross products.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";

export class VectorsPlugin implements ParserPlugin {
  public name = "VectorsPlugin";
  public priority = 80;

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    // Identifies vector flags: unit hats (i^, j^), bold letters, dots/crosses, coordinate bounds, or arrow words
    return (
      trimmed.includes("·") ||
      trimmed.includes("×") ||
      /\\vec|\\hat|[a-z]\^|i\s*cap|j\s*cap|k\s*cap/i.test(trimmed) ||
      /\b[0-9]*[ijk]\b/i.test(trimmed) ||
      (/^\|[^|]+\|$/.test(trimmed))
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Matches coordinates in i, j, k unit vectors e.g. 2i + 3j - 4k
    const stripped = trimmed.replace(/\s+/g, "");
    if (/^[+-]?[0-9]*[ijk](?:[+-][0-9]*[ijk])*$/i.test(stripped)) {
      const matches = stripped.match(/[+-]?[0-9]*[ijk]/ig);
      if (matches) {
        const latexTerms = matches.map((term, index) => {
          const match = term.match(/^([+-]?)([0-9]*)([ijk])$/i);
          if (!match) return "";
          const sign = match[1];
          const coef = match[2];
          const unit = match[3].toLowerCase();
          
          const termLatex = `${coef}\\hat{${unit}}`;
          if (sign === "-") {
            return index === 0 ? `-${termLatex}` : ` - ${termLatex}`;
          } else if (sign === "+") {
            return index === 0 ? termLatex : ` + ${termLatex}`;
          } else {
            return index === 0 ? termLatex : ` + ${termLatex}`;
          }
        });
        return {
          latex: latexTerms.join(""),
          confidence: 0.95
        };
      }
    }

    // Matches standard vector magnitude expression e.g. |a| or |vec(a)|
    const magnitudeRegex = /^\|\s*([a-zA-Z])\s*\|$/;
    const magMatch = trimmed.match(magnitudeRegex);
    if (magMatch) {
      return {
        latex: `\\left| \\vec{${magMatch[1]}} \\right|`,
        confidence: 0.90
      };
    }

    return null;
  }
}
